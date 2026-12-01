import { localDay } from "../../learning.js";
import type { State } from "../../model";
import { shiftDay } from "./plan.ts";

export function firstReminderDay(time: string, now = new Date()) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const today: string = localDay(now);
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute <= now.getHours() * 60 + now.getMinutes()
    ? shiftDay(today, 1)
    : today;
}

export function reminderDue(
  reminder: State["dailyStudyReminder"],
  lastShown: string | null,
  now: Date,
) {
  const day: string = localDay(now);
  if (
    !reminder ||
    typeof reminder.time !== "string" ||
    !reminder.startsOn ||
    day < reminder.startsOn ||
    day === lastShown
  )
    return false;
  const [hour, minute] = reminder.time.split(":").map(Number);
  return now.getHours() * 60 + now.getMinutes() >= hour * 60 + minute;
}

// Floating local time keeps the reminder at the chosen wall-clock hour.
export function dailyReminder(time: string, now = new Date()) {
  const start = firstReminderDay(time, now);
  if (!start) return null;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Lernvane//Max study plan//EN",
    "BEGIN:VEVENT",
    "UID:daily-study-reminder@cramly",
    "DTSTAMP:" +
      now
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d+Z$/, "Z"),
    "DTSTART:" + start.replaceAll("-", "") + "T" + time.replace(":", "") + "00",
    "DURATION:PT5M",
    "RRULE:FREQ=DAILY",
    "TRANSP:TRANSPARENT",
    "SUMMARY:Open your Lernvane daily study plan",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:PT0M",
    "DESCRIPTION:Time for your daily study plan.",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
