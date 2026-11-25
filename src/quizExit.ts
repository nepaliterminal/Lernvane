export function createQuizExitGuard() {
  let protectedAttempt = false;
  return {
    canLeave(ask = (message: string) => window.confirm(message)) {
      return (
        !protectedAttempt ||
        ask("Leave this quiz? Your answers will not be saved.")
      );
    },
    protect(target: EventTarget) {
      protectedAttempt = true;
      const beforeUnload = (event: Event) => {
        event.preventDefault();
        (event as BeforeUnloadEvent).returnValue = true;
      };
      target.addEventListener("beforeunload", beforeUnload);
      return () => {
        protectedAttempt = false;
        target.removeEventListener("beforeunload", beforeUnload);
      };
    },
  };
}
