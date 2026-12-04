/* global __APP_VERSION__, __APP_COMMIT__, __BUILD_TIME__ */

export default function Footer() {
  const version = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "1.0.0";
  const commit = typeof __APP_COMMIT__ !== "undefined" ? __APP_COMMIT__ : "local";
  const buildTimeIso = typeof __BUILD_TIME__ !== "undefined" ? __BUILD_TIME__ : "";

  const formattedTime = buildTimeIso
    ? new Date(buildTimeIso).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "dev";

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <span>
          © {new Date().getFullYear()} QuickBasket · Smart Quick-Commerce Grocery System (SQGS) — ESILV Software Engineering
        </span>
        <span className="site-footer-version" title={buildTimeIso ? `Deployed at ${buildTimeIso}` : undefined}>
          v{version} ({commit}) · Last deployed: {formattedTime}
        </span>
      </div>
    </footer>
  );
}
