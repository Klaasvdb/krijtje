// Krijtje: het achtergrondproces. Elke functie die zonder open pagina moet
// werken, start hier.
import { start as aanwezigheid } from "./aanwezigheid/achtergrond.js";
aanwezigheid();

// Een klik op het icoon in de werkbalk opent de instellingen.
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
