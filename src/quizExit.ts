type LeavePrompt = (leave: () => void, stay: () => void) => void;

export function createQuizExitGuard(prompt?: LeavePrompt) {
  let protectedAttempt = false;
  return {
    canLeave(ask = (message: string) => window.confirm(message)) {
      return (
        !protectedAttempt ||
        ask("Leave this quiz? Your answers will not be saved.")
      );
    },
    requestLeave(leave: () => void, stay: () => void = () => {}) {
      if (!protectedAttempt) return leave();
      if (prompt) return prompt(leave, stay);
      if (this.canLeave()) leave();
      else stay();
    },
    protect() {
      protectedAttempt = true;
      return () => {
        protectedAttempt = false;
      };
    },
  };
}
