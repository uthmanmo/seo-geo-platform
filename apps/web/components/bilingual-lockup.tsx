/** Wordmark. No letter-spacing and no kashida. Arabic needs native-speaker review. */
export function BilingualLockup() {
  return (
    <span className="lockup">
      <bdi>رصد</bdi> {/* jsx-literal:allow brand lockup */}
      <span lang="en" dir="ltr">
        Rasad {/* jsx-literal:allow brand lockup */}
      </span>
    </span>
  );
}
