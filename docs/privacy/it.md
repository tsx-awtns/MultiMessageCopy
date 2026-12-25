# MultiMessageCopy: Informativa sulla privacy

Versione 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Questo documento spiega con quali dati lavora MultiMessageCopy, dove vanno e come li elimini. Descrive ciò che fa il codice sorgente pubblicato.

## Di cosa tratta questo documento

MultiMessageCopy è un progetto open source pubblicato da Eiris su GitHub. È composto da due parti: il plugin, che funziona dentro Discord, Vesktop, Equibop o il tuo browser, e il programma di installazione per Windows con i suoi script PowerShell.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git e il registro npm appartengono ad altri. Trattano i dati secondo le proprie regole, e questo documento non parla a nome loro.

MultiMessageCopy non ha un server né un account proprio. Non contiene pubblicità, analisi o tracciamento e non invia al progetto i tuoi messaggi o le tue impostazioni.

## Cosa legge il plugin in Discord

Il plugin lavora solo con messaggi che il tuo account Discord può già vedere. Li legge quando selezioni, copi, salvi come immagine o esporti, oppure quando apri una di queste finestre. Può includere:

- il testo dei messaggi, il loro orario, le modifiche, le risposte, i messaggi inoltrati, i messaggi fissati e i link
- nomi, nomi visualizzati, soprannomi del server, ID utente e avatar delle persone nella chat
- nomi e ID della chat o del canale, del server e dei ruoli menzionati
- allegati, immagini, video, sticker, emoji e anteprime dei link
- reazioni con il loro numero, e sondaggi con le risposte e il numero di voti. Il plugin non legge chi ha reagito o votato.
- il tuo ID utente, per contrassegnare i tuoi messaggi in un'esportazione

I messaggi più vecchi vengono caricati tramite l'app Discord con il tuo normale accesso a Discord. Il plugin non legge né salva la tua password o il tuo token di accesso.

Lo scopo è sempre la funzione che hai avviato. I messaggi selezionati restano in memoria finché non lasci la selezione, chiudi la finestra o termini l'app.

## Cosa viene salvato sul tuo dispositivo

- Impostazioni del plugin: le tue scelte, per esempio formato, colori, lingua e se i nomi vengono nascosti. La mod del client, Vencord o Equicord, le salva insieme alle altre sue impostazioni. Le parole che inserisci per nasconderle non vengono salvate.
- Ultima esportazione: per ogni chat esportata per intero, l'ID del canale, l'ID del messaggio più recente e l'ora. Questo rende possibile «Nuovi dal». Lì non viene salvato alcun testo dei messaggi.
- Appunti: ciò che copi finisce negli appunti del tuo sistema. Windows può conservare una cronologia degli appunti o sincronizzarla, se l'hai attivata.
- File esportati: vengono salvati dove scegli tu. MultiMessageCopy non tiene un elenco e non li elimina mai.
- File temporanei sul computer: ogni esportazione viene prima scritta in una cartella il cui nome inizia con mmc-work-export. Può contenere i messaggi, i media e i file finiti di questa esportazione in forma leggibile. Viene rimossa quando chiudi l'esportazione finita, quando annulli e quando l'esportazione non riesce. Dopo un arresto anomalo la rimuove l'esportazione successiva. I dati eliminati possono restare su un'unità finché non vengono sovrascritti. Il vecchio programma di aggiornamento PowerShell usa una cartella che inizia con mmc-update.

## Quando i dati lasciano il tuo dispositivo

Non tutto è locale. Esistono queste connessioni:

- Discord (discord.com): caricamento dei messaggi più vecchi per «Seleziona tutto» e per le esportazioni. Discord vede quale canale viene richiesto, come quando scorri verso l'alto in una chat.
- Server multimediali di Discord (cdn.discordapp.com, media.discordapp.net e simili): download dei file se attivi il download dei contenuti multimediali, e delle immagini per creare PDF e immagini.
- GitHub (github.com, api.github.com, raw.githubusercontent.com e i suoi server di download): il controllo degli aggiornamenti all'avvio dell'app, se è attivo, e sempre quando apri le impostazioni del plugin o cerchi aggiornamenti. Anche gli aggiornamenti e il programma di installazione vengono scaricati da lì.

Ogni server a cui ti connetti vede il tuo indirizzo IP, l'ora e dettagli tecnici come il nome del programma. MultiMessageCopy non aggiunge nomi, contenuti di messaggi o identificatori propri alle richieste a GitHub. GitHub mostra al progetto quante volte un file è stato scaricato, ma non da chi.

Anche un file HTML esportato può contattare Discord: se non hai scaricato i contenuti multimediali, il browser carica le immagini dai server di Discord quando qualcuno apre il file. I file PDF, Word ed Excel e le esportazioni con contenuti scaricati contengono le immagini oppure solo link.

## Messaggi di altre persone

Un'esportazione o una copia contiene di solito dati personali di altre persone. Decidi tu cosa salvare, dove conservarlo e a chi darlo, e ne sei responsabile. A seconda di dove vivi e di come lo usi, possono valere la protezione dei dati, il diritto d'autore, la riservatezza e le condizioni di Discord.

- Esporta solo ciò che ti serve ed eliminalo quando non ti serve più.
- Chiedi alle persone interessate prima di trasmettere o pubblicare i loro messaggi.
- Le esportazioni non sono protette da password. I file HTML sono cifrati in modo che le modifiche si notino, ma la chiave è nel file. Chiunque abbia un file può leggerlo.

## Nascondere i nomi

«Nascondi nomi» sostituisce nomi conosciuti, ID, avatar, link di Discord e nomi di file, oltre alle parole che aggiungi. Funziona sul tuo dispositivo, prima che qualcosa venga copiato o salvato.

È un aiuto, non una garanzia di anonimato. Soprannomi che il plugin non conosce, nomi molto corti, stile di scrittura, orari, immagini, altri link e il contenuto stesso possono ancora rivelare chi è una persona. Controlla sempre il risultato prima di condividerlo.

## Programma di installazione e aggiornamenti

Il programma di installazione e gli script non leggono i messaggi di Discord. Cercano Discord, Vesktop, Equibop, browser, cartelle del codice sorgente e strumenti di compilazione sul tuo computer: in cartelle note, tra i programmi in esecuzione e nell'elenco dei programmi installati di Windows. Il risultato resta sul tuo computer.

- GitHub: la versione più recente di MultiMessageCopy e i suoi file, il codice sorgente di Vencord o Equicord, anche quando chiedi al programma di installazione di prendere la loro versione più recente, e il programma con cui questi progetti collegano Discord alla loro build.
- Registro npm (registry.npmjs.org): pnpm e i pacchetti di cui Vencord o Equicord hanno bisogno per la build. La build stessa può caricare altri file richiesti da questi progetti.
- nodejs.org e GitHub: copie private di Node.js e Git, solo se mancano o non sono adatti e solo dopo il tuo consenso.
- GitHub e nodejs.org: le versioni più recenti di Vencord, Equicord, Vesktop, Equibop, Git e Node.js, all'avvio del programma di installazione, quando cerchi di nuovo o aggiungi una cartella e al termine di un'attività, per esempio dopo un aggiornamento riuscito. Cerca solo ciò che ha trovato su questo computer.

Il programma di installazione conserva i suoi dati nella cartella MultiMessageCopy in %APPDATA% e %LOCALAPPDATA%:

- le cartelle sorgente, le destinazioni e le versioni installate, e le tue impostazioni del programma di installazione
- il browser che hai confermato nella configurazione del browser, con un checksum di quella build. Il programma di installazione non legge dati del browser
- registri con i passaggi, i percorsi delle cartelle e i messaggi degli strumenti di compilazione. I percorsi possono contenere il tuo nome utente di Windows. I registri più vecchi di 30 giorni vengono eliminati al successivo avvio del programma di installazione.
- backup della cartella del plugin e del file di impostazioni in cui Vesktop o Equibop conservano la cartella scelta. Per impostazione predefinita vengono conservati i 10 backup del plugin più recenti di ogni installazione.
- copie dei file che hai modificato tu in una cartella di Vencord o Equicord, create prima di un aggiornamento di quella cartella. Per impostazione predefinita vengono conservate le 10 copie più recenti di ogni cartella.
- un registro di ogni modifica: la cartella, i commit e i nomi e checksum dei file modificati. Insieme a una copia della build precedente serve ad annullare una modifica interrotta. La copia della build viene eliminata quando la modifica è terminata o annullata. Delle modifiche terminate vengono conservati per impostazione predefinita i 20 registri più recenti.
- rapporti di diagnosi, solo se ne salvi uno. Nomi utente, percorsi delle cartelle, indirizzi e nomi dei file che hai modificato vengono omessi. Una diagnosi chiede a GitHub l'ultima versione e non invia altro.
- una copia del programma di installazione, così il plugin può avviarlo, e gli strumenti di compilazione privati

I registri e i backup non contengono messaggi di Discord, e nulla di tutto questo viene inviato.

## Desktop e browser

Sul desktop, i download multimediali, i PDF, le immagini e il programma di installazione usano un componente di supporto che funziona fuori dalla pagina di Discord. Accetta come indirizzi solo i server multimediali di Discord e GitHub.

Nel browser questo componente non esiste. Le impostazioni e l'ultima esportazione vengono conservate nella memoria del browser per discord.com o dall'estensione, i file vengono salvati come normali download, e PDF, creazione di immagini e programma di installazione non sono disponibili. Cancellare i dati del browser per discord.com elimina questa memoria.

## Per quanto tempo restano i dati e come eliminarli

- «Privacy e dati» nelle impostazioni del plugin mostra cosa è salvato. Lì puoi eliminare le ultime esportazioni, i registri, i backup e i file temporanei.
- «Privacy e dati» nel programma di installazione fa lo stesso per registri, backup, file temporanei e strumenti di compilazione privati.
- Anche i registri delle modifiche e i rapporti di diagnosi si possono eliminare nel programma di installazione. I registri e i backup di una modifica non terminata restano finché non decidi.
- I file esportati, gli appunti e i download restano finché non li elimini.
- La disinstallazione rimuove la cartella del plugin e compila la mod del client senza di esso. Le impostazioni del plugin, le ultime esportazioni, i dati del programma di installazione e la cartella sorgente restano, così puoi tornare indietro. Dopo puoi eliminare %APPDATA%\MultiMessageCopy e %LOCALAPPDATA%\MultiMessageCopy.
- Se hai attivato una sincronizzazione cloud in Vencord o Equicord, le impostazioni del plugin possono farne parte. Lo controlli nella mod del client.

## Domande e modifiche

Il progetto non riceve i tuoi messaggi, le tue impostazioni o le tue esportazioni, quindi non può consultarli, correggerli o eliminarli per te. Per i dati in possesso di Discord, GitHub o altri, rivolgiti a loro.

Le domande su MultiMessageCopy si possono fare nella pagina delle segnalazioni del progetto su GitHub. Quella pagina è pubblica, quindi non pubblicarvi dati privati o messaggi.

Questo documento fa parte del plugin e cambia con esso. La versione e la data sono indicate in alto, e le versioni precedenti si possono leggere nella cronologia del repository.

---

Questo file viene generato da `privacy/it.json`. Lo stesso testo fa parte del plugin e del programma di installazione e lì può essere letto senza internet.
