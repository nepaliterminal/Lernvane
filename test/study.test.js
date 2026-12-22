import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { generateOffline, generateStudySet, parseStudySet, studySetPrompt } from '../docs/generator.js';
import { dailyCount, exportCSV, isPro, recordGeneration, redeemCode, scoreQuiz } from '../docs/study-data.js';

const notes = 'A cell is the basic unit of life. The nucleus is the control center. Mitochondria are organelles that supply energy. Ribosomes are structures that build proteins.';
const fixture = {
  flashcards: [{ front: 'What is a cell?', back: 'Basic unit of life' }],
  quiz: [{ question: 'What is a cell?', choices: ['Unit of life', 'Tissue', 'Organ', 'Organism'], answerIndex: 0, explanation: 'Cells make up living things.' }],
};

test('classic checkout points to protected workspace Plans, not a personal payment destination', async () => {
  const page = await readFile(new URL('../docs/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /cash\.app\/\$|\$[a-z_]+\b/i);
  assert.doesNotMatch(page, /paypal\.com|buy\.stripe\.com/i);
  assert.match(page, /id="stripe-link"[^>]+href="\/\?plans"/);
});

test('normalizes fenced AI output, rejects invalid items, and respects the limit', () => {
  const response = { flashcards: [null, ...fixture.flashcards, ...fixture.flashcards],
    quiz: [{ ...fixture.quiz[0], choices: ['A', 'a', 'C', 'D'] }, ...fixture.quiz, ...fixture.quiz] };
  assert.deepEqual(parseStudySet('```json\n' + JSON.stringify(response) + '\n```', 1), fixture);
  assert.throws(() => parseStudySet('{"flashcards":[]}', 5), /usable study set/);
});

test('builds definition and cloze cards and grades four distinct choices offline', () => {
  const { flashcards, quiz } = generateOffline(notes + ' Chloroplasts capture sunlight.', 10, () => 0.5);
  assert.ok(flashcards.some(({ back }) => back === 'the basic unit of life.'));
  assert.ok(flashcards.some(({ front, back }) => front.includes('___') && back === 'Chloroplasts'));
  assert.ok(quiz.length >= 4);
  assert.ok(quiz.every(({ choices }) => choices.length === 4 && new Set(choices).size === 4));
  const concepts = ['A cell', 'The nucleus', 'Mitochondria', 'Ribosomes'];
  assert.ok(quiz.every(({ choices }) => choices.every((choice) => concepts.includes(choice))));
  assert.equal(scoreQuiz(quiz, quiz.map(({ answerIndex }) => answerIndex)), quiz.length);
  assert.equal(scoreQuiz(quiz, []), 0);
});

test('uses fewer choices instead of padding with words or a different answer type', () => {
  const sparseNotes = 'Photosynthesis is how plants turn light into energy. ' +
    'Chlorophyll is the green pigment. Stomata are pores that let gases out. 1776: independence.';
  const { quiz } = generateOffline(sparseNotes, 10, () => 0.5);
  const expected = ['Chlorophyll', 'Photosynthesis', 'Stomata'];
  assert.equal(quiz.length, expected.length);
  assert.deepEqual(quiz.map(({ choices, answerIndex }) => choices[answerIndex]).sort(), expected);
  assert.ok(quiz.every(({ choices }) => choices.length === 3 && choices.every((choice) => expected.includes(choice))));
});

test('rejects filler choices and remaps the correct answer when validating a cloud question', () => {
  const set = {
    ...fixture,
    quiz: [{
      question: 'Which term describes the control center?',
      choices: ['structures', 'Nucleus', 'proteins', 'Ribosomes'],
      answerIndex: 1,
    }],
  };
  assert.deepEqual(parseStudySet(JSON.stringify(set), 10, notes).quiz, [{
    question: set.quiz[0].question,
    choices: ['Nucleus', 'Ribosomes'],
    answerIndex: 0,
    explanation: '',
  }]);
  set.quiz[0].choices[3] = 'Organism';
  assert.throws(() => parseStudySet(JSON.stringify(set), 10, notes), /usable study set/);
});

test('retains short valid decks even when notes provide no plausible wrong answers', () => {
  assert.deepEqual(generateOffline('Ice is cold.', 10), {
    flashcards: [{ front: 'What is Ice?', back: 'cold.' }], quiz: [],
  });
});

test('requests a grounded study set through the Lernvane AI route', async () => {
  const grounded = { ...fixture, quiz: [{
    question: 'Which term describes the control center?',
    choices: ['The nucleus', 'Mitochondria'],
    answerIndex: 0,
    explanation: 'The nucleus is the control center.',
  }] };
  const result = await generateStudySet(notes, { limit: 10, provider: 'cloud', fetcher: async (url, options) => {
    assert.equal(url, '/api/ai');
    assert.equal(JSON.parse(options.body).kind, 'quiz');
    assert.match(options.body, /Mitochondria/);
    return { ok: true, json: async () => ({ ...grounded, source: 'cloud' }) };
  } });
  assert.deepEqual(result, { ...grounded, source: 'cloud' });
});

test('uses local generation if Lernvane AI fails', async () => {
  const blocked = await generateStudySet(notes, { limit: 3, provider: 'cloud', fetcher: async (url) => {
    assert.equal(url, '/api/ai');
    return { ok: false, status: 403 };
  } });
  assert.equal(blocked.source, 'fallback');
  assert.equal(blocked.flashcards.length, 3);
  const offline = await generateStudySet(notes, { limit: 3, provider: 'cloud',
    fetcher: async () => { throw new Error('Offline'); } });
  assert.equal(offline.source, 'fallback');
  assert.equal(offline.flashcards.length, 3);
  const invalid = await generateStudySet(notes, { limit: 3, provider: 'cloud', fetcher: async () => ({
    ok: false, json: async () => ({ error: 'Generated set was not grounded.' }),
  }) });
  assert.equal(invalid.source, 'fallback');
  assert.equal(invalid.quiz.length, 3);
});

test('resets generation usage on the next local calendar day', () => {
  const day = new Date(2026, 10, 22, 23, 59);
  const usage = recordGeneration(recordGeneration(null, day), day);
  assert.equal(dailyCount(usage, day), 2);
  assert.equal(dailyCount(usage, new Date(2026, 10, 23)), 0);
});

test('redeems a valid code once on this browser for 31 days', async () => {
  const hash = createHash('sha256').update('CRAMLY-TEST').digest('hex');
  const result = await redeemCode(' cramly-test ', [hash], [], 1_000);
  assert.deepEqual(result, { hash, expiresAt: 1_000 + 31 * 86_400_000 });
  assert.ok(isPro(result, result.expiresAt - 1));
  assert.equal(isPro(result, result.expiresAt), false);
  assert.equal(await redeemCode('CRAMLY-TEST', [hash], [hash]), null);
  assert.equal(await redeemCode('CRAMLY-OTHER', [hash]), null);
});

test('escapes multiline CSV and neutralizes spreadsheet formulas', () => {
  assert.equal(exportCSV([{ front: 'What is "life"?', back: '=A1\nB' }]), '"Front","Back"\r\n"What is ""life""?","\'=A1\nB"');
});

test('prompts for concept tags, distinct facts, and varied recall/application questions', () => {
  const prompt = studySetPrompt(notes, 8);
  assert.match(prompt, /"topic":"specific concept"/);
  assert.match(prompt, /distinct concepts and facts/i);
  assert.match(prompt, /recall and application/i);
});

test('deduplicates repeated facts and keeps single-definition terms on short notes', () => {
  const photosynthesis =
    'Chloroplasts are where photosynthesis happens in plant cells. ' +
    'Chlorophyll absorbs light energy. ' +
    'Plants use light energy, water, and carbon dioxide to make sugars and release oxygen. ' +
    'Light-dependent reactions take place in thylakoids. ' +
    'The Calvin cycle uses carbon dioxide to build sugar precursors.';
  const aiOutput = {
    flashcards: [{ front: 'What absorbs light energy?', back: 'Chlorophyll' }],
    quiz: [
      {
        question: 'What does the Calvin cycle use to build sugar precursors?',
        topic: 'Calvin cycle',
        choices: ['carbon dioxide', 'oxygen', 'water'],
        answerIndex: 0,
        explanation: 'The Calvin cycle uses carbon dioxide to build sugar precursors.',
      },
      {
        question: 'What does the Calvin cycle build from carbon dioxide?',
        topic: 'Calvin cycle',
        choices: ['sugar precursors', 'chlorophyll', 'thylakoids'],
        answerIndex: 0,
        explanation: 'The Calvin cycle uses carbon dioxide to build sugar precursors.',
      },
      {
        question: 'Where does photosynthesis happen in plant cells?',
        topic: 'Chloroplasts',
        choices: ['Chloroplasts', 'thylakoids', 'Chlorophyll'],
        answerIndex: 0,
        explanation: 'Chloroplasts are where photosynthesis happens in plant cells.',
      },
      {
        question: 'Where do light-dependent reactions take place?',
        topic: 'Light-dependent reactions',
        choices: ['thylakoids', 'Chloroplasts', 'sugars'],
        answerIndex: 0,
        explanation: 'Light-dependent reactions take place in thylakoids.',
      },
    ],
  };
  const parsed = parseStudySet(JSON.stringify(aiOutput), 8, photosynthesis);
  assert.deepEqual(
    parsed.quiz.map((q) => q.topic),
    ['Calvin cycle', 'Chloroplasts', 'Light-dependent reactions'],
  );
  assert.equal(parsed.quiz.length, 3);
});

test('offline quiz questions carry concept topics and vary prompt framing', () => {
  const { quiz } = generateOffline(notes, 10, () => 0.5);
  assert.ok(quiz.length >= 4);
  assert.ok(quiz.every((q) => typeof q.topic === 'string' && q.topic.length > 0));
  assert.ok(new Set(quiz.map((q) => q.question.split('?')[0])).size >= 2);
});

test('keeps distinct-concept questions that share a multi-fact sentence', () => {
  const weather =
    'Evaporation turns liquid water into vapor. ' +
    'Rising humid air expands and cools to the dew point, producing droplets, and pavement increases runoff and reduces infiltration.';
  const aiOutput = {
    flashcards: [{ front: 'What is evaporation?', back: 'Liquid water turning into vapor' }],
    quiz: [
      {
        question: 'What happens when rising humid air cools to the dew point?',
        topic: 'Dew point',
        choices: ['droplets', 'vapor'],
        answerIndex: 0,
        explanation: 'Rising humid air expands and cools to the dew point, producing droplets.',
      },
      {
        question: 'What does pavement increase in the water cycle?',
        topic: 'Runoff',
        choices: ['runoff', 'infiltration'],
        answerIndex: 0,
        explanation: 'Pavement increases runoff and reduces infiltration.',
      },
      {
        question: 'What turns liquid water into vapor?',
        topic: 'Evaporation',
        choices: ['Evaporation', 'infiltration'],
        answerIndex: 0,
        explanation: 'Evaporation turns liquid water into vapor.',
      },
    ],
  };
  const parsed = parseStudySet(JSON.stringify(aiOutput), 8, weather);
  assert.deepEqual(
    parsed.quiz.map((q) => q.topic),
    ['Dew point', 'Runoff', 'Evaporation'],
  );
});

test('drops paraphrased questions about the same fact even when topic labels differ', () => {
  const notes = [
    'Chlorophyll absorbs light energy in the thylakoid membranes.',
    'The Calvin cycle builds glucose in the stroma.',
    'Stomata open to take in carbon dioxide for photosynthesis.',
  ].join(' ');
  const aiOutput = {
    flashcards: [{ front: 'Chlorophyll', back: 'Absorbs light energy.' }],
    quiz: [
      {
        topic: 'Chlorophyll',
        question: 'Which pigment absorbs light energy in the thylakoid membranes?',
        choices: ['Chlorophyll', 'Stroma', 'Stomata'],
        answerIndex: 0,
        explanation: 'Chlorophyll absorbs light energy in the thylakoid membranes.',
      },
      {
        topic: 'Light absorption',
        question: 'What molecule captures light energy inside thylakoid membranes?',
        choices: ['Chlorophyll', 'Stroma', 'Stomata'],
        answerIndex: 0,
        explanation: 'Chlorophyll absorbs light energy in the thylakoid membranes.',
      },
      {
        topic: 'Calvin cycle',
        question: 'Where does the Calvin cycle build glucose?',
        choices: ['Stroma', 'Chlorophyll', 'Stomata'],
        answerIndex: 0,
        explanation: 'The Calvin cycle builds glucose in the stroma.',
      },
      {
        topic: 'Stomata',
        question: 'Which pores take in carbon dioxide?',
        choices: ['Stomata', 'Stroma', 'Chlorophyll'],
        answerIndex: 0,
        explanation: 'Stomata open to take in carbon dioxide.',
      },
    ],
  };
  const parsed = parseStudySet(JSON.stringify(aiOutput), 8, notes);
  assert.deepEqual(
    parsed.quiz.map((q) => q.topic),
    ['Chlorophyll', 'Calvin cycle', 'Stomata'],
  );
});

test('keeps distinct-topic distinct-answer questions that share a sentence and explanation', () => {
  const notes =
    'In chloroplasts, chlorophyll absorbs light energy and the Calvin cycle builds glucose in the stroma. ' +
    'Stomata open to take in carbon dioxide.';
  const sharedExplanation =
    'In chloroplasts, chlorophyll absorbs light energy and the Calvin cycle builds glucose in the stroma.';
  const aiOutput = {
    flashcards: [{ front: 'Chlorophyll', back: 'Absorbs light energy.' }],
    quiz: [
      {
        topic: 'Chlorophyll',
        question: 'Which pigment absorbs light energy in chloroplasts?',
        choices: ['Chlorophyll', 'Stroma', 'Stomata'],
        answerIndex: 0,
        explanation: sharedExplanation,
      },
      {
        topic: 'Calvin cycle',
        question: 'Where does the Calvin cycle build glucose in chloroplasts?',
        choices: ['Stroma', 'Chlorophyll', 'Stomata'],
        answerIndex: 0,
        explanation: sharedExplanation,
      },
      {
        topic: 'Stomata',
        question: 'Which pores take in carbon dioxide?',
        choices: ['Stomata', 'Stroma', 'Chlorophyll'],
        answerIndex: 0,
        explanation: 'Stomata open to take in carbon dioxide.',
      },
    ],
  };
  const parsed = parseStudySet(JSON.stringify(aiOutput), 8, notes);
  assert.deepEqual(
    parsed.quiz.map((q) => q.topic),
    ['Chlorophyll', 'Calvin cycle', 'Stomata'],
  );
});

test('drops inverse-fact questions from the same sentence even when topic and answer differ', () => {
  const notes = [
    'Chlorophyll absorbs light energy.',
    'The Calvin cycle builds glucose in the stroma.',
    'Stomata open to take in carbon dioxide.',
  ].join(' ');
  const aiOutput = {
    flashcards: [{ front: 'Chlorophyll', back: 'Absorbs light energy.' }],
    quiz: [
      {
        topic: 'Chlorophyll',
        question: 'Which pigment absorbs light energy?',
        choices: ['Chlorophyll', 'Stroma', 'Stomata'],
        answerIndex: 0,
        explanation: 'Chlorophyll absorbs light energy.',
      },
      {
        topic: 'Light absorption',
        question: 'What does chlorophyll absorb?',
        choices: ['light energy', 'carbon dioxide', 'glucose'],
        answerIndex: 0,
        explanation: 'Chlorophyll absorbs light energy.',
      },
      {
        topic: 'Calvin cycle',
        question: 'Where does the Calvin cycle build glucose?',
        choices: ['Stroma', 'Chlorophyll', 'Stomata'],
        answerIndex: 0,
        explanation: 'The Calvin cycle builds glucose in the stroma.',
      },
      {
        topic: 'Stomata',
        question: 'Which pores take in carbon dioxide?',
        choices: ['Stomata', 'Stroma', 'Chlorophyll'],
        answerIndex: 0,
        explanation: 'Stomata open to take in carbon dioxide.',
      },
    ],
  };
  const parsed = parseStudySet(JSON.stringify(aiOutput), 8, notes);
  assert.deepEqual(
    parsed.quiz.map((q) => q.topic),
    ['Chlorophyll', 'Calvin cycle', 'Stomata'],
  );
});

test('keeps multiword answers whole and rejoins wrapped lines in local cloze cards', () => {
  const wrapped = 'Chloroplasts are where photosynthesis happens in plant cells.\n' +
    'Chlorophyll absorbs light energy. Plants use light energy, water, and carbon dioxide\n' +
    'to make sugars and release oxygen. Light-dependent reactions take place in\n' +
    'thylakoids. The Calvin cycle uses carbon dioxide to build sugar precursors.';
  const { flashcards } = generateOffline(wrapped, 20, () => 0.5);
  const answers = flashcards.map(({ back }) => back);
  assert.ok(answers.includes('carbon dioxide'));
  assert.ok(answers.includes('light energy'));
  assert.ok(answers.includes('Calvin cycle'));
  for (const fragment of ['dioxide', 'carbon', 'energy', 'cycle', 'precursors'])
    assert.ok(!answers.includes(fragment), fragment);
  assert.ok(flashcards.some(({ front, back }) => back === 'thylakoids' &&
    front === 'Light-dependent reactions take place in ___.'));
  assert.ok(flashcards.every(({ front, back }) => !front.includes('___') || !front.includes(back)));
});

test('keeps separate definition lines apart when rejoining wrapped text', () => {
  const { quiz } = generateOffline('evaporation: liquid water turning into vapor\n' +
    'condensation: vapor cooling into droplets\nrunoff: water flowing over land', 10, () => 0.5);
  assert.deepEqual(quiz.map(({ choices, answerIndex }) => choices[answerIndex]).sort(),
    ['condensation', 'evaporation', 'runoff']);
});

test('reports why Lernvane AI failed when it falls back to local generation', async () => {
  const failed = await generateStudySet(notes, { limit: 3, provider: 'cloud', fetcher: async () => ({
    ok: false, status: 502, json: async () => ({ error: 'Lernvane AI is unavailable right now.' }),
  }) });
  assert.equal(failed.source, 'fallback');
  assert.equal(failed.reason, 'Lernvane AI is unavailable right now.');
  const local = await generateStudySet(notes, { limit: 3, provider: 'offline' });
  assert.equal(local.source, 'offline');
  assert.equal(local.reason, undefined);
});

test('prefers the rightmost phrase when repeated multiword terms overlap', () => {
  const { flashcards } = generateOffline('Leaves absorb carbon dioxide from air. Roots never absorb carbon dioxide at night.',
    20, () => 0.5);
  const answers = flashcards.map(({ back }) => back);
  assert.ok(answers.includes('carbon dioxide'));
  for (const fragment of ['absorb carbon', 'dioxide']) assert.ok(!answers.includes(fragment), fragment);
});

test('does not join lowercase prose onto an unpunctuated Markdown heading', () => {
  const { flashcards } = generateOffline('## Photosynthesis: overview\nplants convert sunlight into sugar.', 20, () => 0.5);
  assert.ok(flashcards.some(({ front, back }) => front === 'What is Photosynthesis?' && back === 'overview'));
  assert.ok(flashcards.some(({ front }) => front === '___ convert sunlight into sugar.'));
});

test('still makes a card for the word after a multiword answer', () => {
  const { flashcards } = generateOffline('Neural networks classify images. Neural networks detect objects.', 20, () => 0.5);
  const answers = flashcards.map(({ back }) => back);
  for (const answer of ['Neural networks', 'classify', 'detect']) assert.ok(answers.includes(answer), answer);
});

test('skips cloze cards that would leave no clue, such as a one-word heading', () => {
  const { flashcards } = generateOffline('## Photosynthesis\nplants convert sunlight into sugar.', 20, () => 0.5);
  assert.ok(flashcards.length);
  assert.ok(flashcards.every(({ front }) => /\p{L}/u.test(front.replaceAll('___', ''))));
});

test('keeps cloze cards whose only clue is a number', () => {
  const { flashcards } = generateOffline('Carbon = 6', 20, () => 0.5);
  assert.deepEqual(flashcards, [{ front: '___ = 6', back: 'Carbon' }]);
});

test('does not blank a single-word answer inside a multiword answer', () => {
  const { flashcards } = generateOffline('Heat pumps heat buildings. Heat pumps save energy.', 20, () => 0.5);
  assert.ok(flashcards.some(({ front, back }) => back === 'heat' && front === 'Heat pumps ___ buildings.'));
  assert.ok(flashcards.some(({ front, back }) => back === 'Heat pumps' && front === '___ heat buildings.'));
});

test('every cloze card has a blank', () => {
  const { flashcards } = generateOffline('Heat pumps heat pumps. Heat pumps heat buildings.', 20, () => 0.5);
  assert.ok(flashcards.length);
  assert.ok(flashcards.every(({ front, back }) => front.includes('___') || front.startsWith('What is')), JSON.stringify(flashcards));
});

test('does not blank part of a hyphenated word', () => {
  const { flashcards } = generateOffline('Carbon (carbon-14) decays slowly.', 20, () => 0.5);
  assert.ok(flashcards.some(({ front, back }) => back === 'Carbon' && front === '___ (carbon-14) decays slowly.'),
    JSON.stringify(flashcards));
});

test('parseStudySet extracts JSON wrapped in prose or fenced blocks', () => {
  const wrapped = 'Here is your study set:\n```json\n' + JSON.stringify(fixture) + '\n```\nGood luck!';
  assert.deepEqual(parseStudySet(wrapped, 5), fixture);
  const bareObject = 'Sure!\n' + JSON.stringify(fixture) + '\nHope this helps.';
  assert.deepEqual(parseStudySet(bareObject, 5), fixture);
});
