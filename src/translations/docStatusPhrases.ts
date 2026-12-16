import type { Language } from '../types';

interface DocSet { first: [string, string]; recalledFirst: [string, string]; rest: string[] }

const sets: Partial<Record<Language, DocSet>> = {
  en: { first: ['Scanning your file', 'Scanning your files'], recalledFirst: ['Pulling the file in from earlier in this chat', 'Pulling the files in from earlier in this chat'], rest: ['Reading the pages', 'Finding the passages that matter', 'Matching them to your question', 'Checking names, numbers and page references', 'Putting the answer together'] },
  de: { first: ['Scannt deine Datei', 'Scannt deine Dateien'], recalledFirst: ['Holt die Datei aus dem bisherigen Chat dazu', 'Holt die Dateien aus dem bisherigen Chat dazu'], rest: ['Liest die Seiten', 'Sucht die relevanten Stellen', 'Verknüpft sie mit deiner Frage', 'Prüft Namen, Zahlen und Seitenverweise', 'Fügt die Antwort zusammen'] },
  fr: { first: ["Analyse de ton fichier", "Analyse de tes fichiers"], recalledFirst: ["Reprise du fichier depuis le début du chat", "Reprise des fichiers depuis le début du chat"], rest: ["Lecture des pages", "Repérage des passages utiles", "Rapprochement avec ta question", "Vérification des noms, chiffres et renvois de pages", "Assemblage de la réponse"] },
  es: { first: ['Escaneando tu archivo', 'Escaneando tus archivos'], recalledFirst: ['Recuperando el archivo de antes en este chat', 'Recuperando los archivos de antes en este chat'], rest: ['Leyendo las páginas', 'Buscando los pasajes importantes', 'Relacionándolos con tu pregunta', 'Comprobando nombres, cifras y referencias de página', 'Preparando la respuesta'] },
  it: { first: ['Scansione del tuo file', 'Scansione dei tuoi file'], recalledFirst: ['Recupero del file di prima in questa chat', 'Recupero dei file di prima in questa chat'], rest: ['Lettura delle pagine', 'Ricerca dei passaggi importanti', 'Collegamento con la tua domanda', 'Verifica di nomi, numeri e riferimenti di pagina', 'Composizione della risposta'] },
  nl: { first: ['Scant je bestand', 'Scant je bestanden'], recalledFirst: ['Haalt het bestand van eerder in deze chat erbij', 'Haalt de bestanden van eerder in deze chat erbij'], rest: ['Leest de pagina’s', 'Zoekt de relevante passages', 'Koppelt ze aan je vraag', 'Controleert namen, cijfers en paginaverwijzingen', 'Zet het antwoord in elkaar'] },
  pl: { first: ['Skanuje twój plik', 'Skanuje twoje pliki'], recalledFirst: ['Przywołuje plik z wcześniejszej części czatu', 'Przywołuje pliki z wcześniejszej części czatu'], rest: ['Czyta strony', 'Wyszukuje istotne fragmenty', 'Dopasowuje je do pytania', 'Sprawdza nazwy, liczby i odwołania do stron', 'Składa odpowiedź'] },
  da: { first: ['Scanner din fil', 'Scanner dine filer'], recalledFirst: ['Henter filen frem fra tidligere i chatten', 'Henter filerne frem fra tidligere i chatten'], rest: ['Læser siderne', 'Finder de relevante passager', 'Knytter dem til dit spørgsmål', 'Tjekker navne, tal og sidehenvisninger', 'Samler svaret'] },
  pt: { first: ['Digitalizando o seu ficheiro', 'Digitalizando os seus ficheiros'], recalledFirst: ['Recuperando o ficheiro de antes neste chat', 'Recuperando os ficheiros de antes neste chat'], rest: ['Lendo as páginas', 'Encontrando as passagens importantes', 'Ligando-as à sua pergunta', 'Verificando nomes, números e referências de página', 'Montando a resposta'] },
  bg: { first: ['Сканира файла ти', 'Сканира файловете ти'], recalledFirst: ['Връща файла от по-рано в този чат', 'Връща файловете от по-рано в този чат'], rest: ['Чете страниците', 'Намира важните пасажи', 'Свързва ги с въпроса ти', 'Проверява имена, числа и препратки към страници', 'Съставя отговора'] },
  hr: { first: ['Skenira tvoju datoteku', 'Skenira tvoje datoteke'], recalledFirst: ['Dohvaća datoteku iz ranijeg dijela chata', 'Dohvaća datoteke iz ranijeg dijela chata'], rest: ['Čita stranice', 'Pronalazi važne odlomke', 'Povezuje ih s tvojim pitanjem', 'Provjerava imena, brojeve i upute na stranice', 'Sastavlja odgovor'] },
  cs: { first: ['Skenuje tvůj soubor', 'Skenuje tvé soubory'], recalledFirst: ['Přivolává soubor z dřívější části chatu', 'Přivolává soubory z dřívější části chatu'], rest: ['Čte stránky', 'Hledá důležité pasáže', 'Spojuje je s tvou otázkou', 'Kontroluje jména, čísla a odkazy na stránky', 'Skládá odpověď'] },
  el: { first: ['Σαρώνει το αρχείο σου', 'Σαρώνει τα αρχεία σου'], recalledFirst: ['Φέρνει το αρχείο από νωρίτερα στη συνομιλία', 'Φέρνει τα αρχεία από νωρίτερα στη συνομιλία'], rest: ['Διαβάζει τις σελίδες', 'Εντοπίζει τα σημαντικά αποσπάσματα', 'Τα συνδέει με την ερώτησή σου', 'Ελέγχει ονόματα, αριθμούς και παραπομπές σελίδων', 'Συνθέτει την απάντηση'] },
  sl: { first: ['Skenira tvojo datoteko', 'Skenira tvoje datoteke'], recalledFirst: ['Prikliče datoteko iz prejšnjega dela klepeta', 'Prikliče datoteke iz prejšnjega dela klepeta'], rest: ['Bere strani', 'Išče pomembne odlomke', 'Povezuje jih z vprašanjem', 'Preverja imena, številke in sklice na strani', 'Sestavlja odgovor'] },
  sv: { first: ['Skannar din fil', 'Skannar dina filer'], recalledFirst: ['Hämtar filen från tidigare i chatten', 'Hämtar filerna från tidigare i chatten'], rest: ['Läser sidorna', 'Hittar de viktiga avsnitten', 'Kopplar dem till din fråga', 'Kontrollerar namn, siffror och sidhänvisningar', 'Sätter ihop svaret'] },
  hi: { first: ['आपकी फ़ाइल स्कैन कर रहा है', 'आपकी फ़ाइलें स्कैन कर रहा है'], recalledFirst: ['चैट में पहले की फ़ाइल वापस ला रहा है', 'चैट में पहले की फ़ाइलें वापस ला रहा है'], rest: ['पन्ने पढ़ रहा है', 'ज़रूरी अंश ढूँढ रहा है', 'उन्हें आपके सवाल से जोड़ रहा है', 'नाम, संख्याएँ और पृष्ठ-संदर्भ जाँच रहा है', 'जवाब तैयार कर रहा है'] },
};

export function docScanPhrases(language: Language, fileCount: number, recalled: boolean): string[] {
  const set = sets[language] ?? sets.en!;
  const first = (recalled ? set.recalledFirst : set.first)[fileCount > 1 ? 1 : 0];
  return [first, ...set.rest];
}

const attachmentRecall: Partial<Record<Language, string[]>> = {
  en: ['Checking what your question refers to', 'Looking through the files and images of this chat', 'Matching your question to what you shared earlier', 'Deciding what the answer needs'],
  de: ['Prüft, worauf sich deine Frage bezieht', 'Schaut in die Dateien und Bilder dieses Chats', 'Gleicht deine Frage mit dem ab, was du geteilt hast', 'Entscheidet, was für die Antwort nötig ist'],
  fr: ['Vérification de ce à quoi se rapporte ta question', 'Examen des fichiers et images de ce chat', 'Rapprochement avec ce que tu as partagé plus tôt', 'Choix de ce dont la réponse a besoin'],
  es: ['Comprobando a qué se refiere tu pregunta', 'Revisando los archivos e imágenes de este chat', 'Relacionando tu pregunta con lo que compartiste antes', 'Decidiendo qué necesita la respuesta'],
  it: ['Verifica di cosa parla la tua domanda', 'Controllo dei file e delle immagini di questa chat', 'Collegamento della domanda a ciò che hai condiviso prima', 'Scelta di ciò che serve per la risposta'],
  nl: ['Controleert waar je vraag over gaat', 'Kijkt door de bestanden en afbeeldingen van deze chat', 'Koppelt je vraag aan wat je eerder deelde', 'Bepaalt wat het antwoord nodig heeft'],
  pl: ['Sprawdza, czego dotyczy pytanie', 'Przegląda pliki i obrazy z tego czatu', 'Dopasowuje pytanie do tego, co udostępniono wcześniej', 'Ustala, czego potrzebuje odpowiedź'],
  da: ['Tjekker, hvad dit spørgsmål handler om', 'Kigger i filerne og billederne i denne chat', 'Knytter spørgsmålet til det, du delte tidligere', 'Afgør, hvad svaret har brug for'],
  pt: ['Verificando a que se refere a sua pergunta', 'Revendo os ficheiros e imagens deste chat', 'Ligando a pergunta ao que partilhou antes', 'Decidindo do que a resposta precisa'],
  bg: ['Проверява за какво се отнася въпросът ти', 'Преглежда файловете и изображенията в този чат', 'Съпоставя въпроса ти с това, което е споделено по-рано', 'Решава от какво се нуждае отговорът'],
  hr: ['Provjerava na što se odnosi pitanje', 'Pregledava datoteke i slike u ovom chatu', 'Povezuje pitanje s onim što je ranije podijeljeno', 'Odlučuje što je potrebno za odgovor'],
  cs: ['Ověřuje, čeho se otázka týká', 'Prochází soubory a obrázky v tomto chatu', 'Spojuje otázku s tím, co bylo dříve sdíleno', 'Rozhoduje, co odpověď potřebuje'],
  el: ['Ελέγχει σε τι αναφέρεται η ερώτησή σου', 'Εξετάζει τα αρχεία και τις εικόνες αυτής της συνομιλίας', 'Συνδέει την ερώτηση με όσα μοιράστηκαν νωρίτερα', 'Αποφασίζει τι χρειάζεται η απάντηση'],
  sl: ['Preverja, na kaj se nanaša vprašanje', 'Pregleduje datoteke in slike v tem klepetu', 'Povezuje vprašanje s tem, kar je bilo prej deljeno', 'Odloča, kaj odgovor potrebuje'],
  sv: ['Kontrollerar vad din fråga gäller', 'Går igenom filerna och bilderna i den här chatten', 'Kopplar frågan till det som delats tidigare', 'Avgör vad svaret behöver'],
  hi: ['जाँच रहा है कि आपका सवाल किस बारे में है', 'इस चैट की फ़ाइलें और तस्वीरें देख रहा है', 'आपके सवाल को पहले साझा की गई चीज़ों से जोड़ रहा है', 'तय कर रहा है कि जवाब के लिए क्या चाहिए'],
};

export function attachmentRecallPhrases(language: Language): string[] {
  return attachmentRecall[language] ?? attachmentRecall.en!;
}
