export function createQuizExitGuard() {
  let protectedAttempt = false;
  return {
    canLeave(ask = (message: string) => window.confirm(message)) {
      return (
        !protectedAttempt ||
        ask("Leave this quiz? Your answers will not be saved.")
      );
    },
    protect() {
      protectedAttempt = true;
      return () => {
        protectedAttempt = false;
      };
    },
  };
}
