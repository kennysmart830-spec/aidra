export const THEME_KEY = "aidra.theme";

/**
 * Runs in <head> before the page paints, so there is no flash: the choice
 * saved on this device if there is one, else the system's setting.
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme="light";}})();`;
