import { createInstance } from "i18next";
import fr from "./fr.json";
import en from "./en.json";
export const languages = { fr: { translation: fr }, en: { translation: en } };
export const i18n = createInstance();
void i18n.init({
  resources: languages,
  lng: "fr",
  fallbackLng: "fr",
  initImmediate: false,
  react: { bindI18nStore: "added" },
  interpolation: { escapeValue: false },
});
