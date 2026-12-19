const THEME_STORAGE_KEY = "pybricks-control-center-theme"

export const THEME_INIT_SCRIPT = `(function(){try{var theme=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});document.documentElement.classList.toggle("dark",theme!=="light")}catch(error){console.error("Failed to load theme preference",error)}})();`

/** Re-applies the saved theme, since React resets `<html>` attributes whenever the root shell remounts. */
export function applySavedDarkMode() {
  try {
    const theme = localStorage.getItem(THEME_STORAGE_KEY)
    document.documentElement.classList.toggle("dark", theme !== "light")
  } catch (error) {
    console.error("Failed to load theme preference", error)
  }
}

export function saveDarkMode(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark)
  try {
    localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light")
  } catch (error) {
    console.error("Failed to save theme preference", error)
  }
}
