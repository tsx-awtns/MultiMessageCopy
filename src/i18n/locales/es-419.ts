// Nexus Realm
// File: i18n/locales/es-419.ts
// Purpose: Latin American Spanish texts.

import type { Translation } from "../en";
import esES from "./es-ES";

const es419: Translation = {
    ...esES,
    alreadySelected: "Ya está seleccionado. Tu límite es {limit}.",
    loadFailed: "No se pudieron cargar los mensajes.",
    clipboardFailed: "No se pudo copiar. Haz clic en la ventana e inténtalo de nuevo.",
    downloadMedia: "Descargar imágenes, videos y archivos",
    videoAudio: "Video y audio",
    desktopOnly: "Necesitas una app de escritorio: Discord, Vesktop o Equibop.",
    pdfBrowser: "No en el navegador. Exporta HTML y imprímelo como PDF.",
    notAvailableHere: "No disponible aquí: {list}",
    autoUpdate: "actualizaciones automáticas",
    limitReached: "Se alcanzó el límite de mensajes, así que pueden faltar mensajes nuevos más antiguos. La próxima exportación empezará en el mismo punto.",
    accessDenied: "Discord negó el acceso a este canal.",
    statusError: "Discord respondió con el estado {status}.",
    connectionFailed: "Falló la conexión.",
    checkFailed: "No se pudieron buscar actualizaciones.",
    updaterOpened: "El actualizador se abrió en una ventana de PowerShell. Reinicia Discord cuando termine.",
    updaterFailed: "No se pudo iniciar el actualizador.",
    incompatible: "Algunas funciones no funcionan con esta versión de Discord. Actualiza Vencord o el plugin.",
    sticker: "Sticker",
    sysAdded: "{name} agregó a {target} al grupo.",
    sysLeft: "{name} salió del grupo.",
    sysRemoved: "{name} eliminó a {target} del grupo.",
    sysCall: "{name} inició una llamada.",
    sysChannelName: "{name} cambió el nombre del canal.",
    sysChannelIcon: "{name} cambió el ícono del canal.",
    sysPinned: "{name} fijó un mensaje.",
    sysJoined: "{name} se unió al servidor.",
    sysBoosted: "{name} mejoró el servidor.",
    sysThread: "{name} inició un hilo.",
    sysPollEnded: "Terminó una encuesta de {name}."
};

export default es419;
