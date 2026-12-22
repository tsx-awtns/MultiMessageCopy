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
    sysPollEnded: "Terminó una encuesta de {name}.",
    installerTitle: "Instalación",
    repairInstall: "Reparar",
    openManager: "Abrir el administrador de instalación",
    uninstallPlugin: "Desinstalar",
    confirmUpdate: "¿Actualizar MultiMessageCopy a {version}?",
    confirmRepair: "¿Reparar esta instalación? La versión instalada se descarga de nuevo, se comprueba y se compila.",
    confirmUninstall: "¿Quitar MultiMessageCopy de esta instalación? Tu configuración, los otros plugins y Vencord se quedan. Antes se hace una copia de seguridad.",
    restartAfter: "Reiniciar {app} al terminar",
    installerWorking: "En curso: {step}",
    installerDone: "Listo. Reinicia {app} para que se aplique el cambio.",
    installerFailed: "El instalador se detuvo: {error}",
    installerBrowser: "En el navegador, actualiza recargando la extensión o el userscript. El administrador de instalación funciona en Windows.",
    updateExplainInstaller: "Actualizar ahora usa el instalador de MultiMessageCopy. Comprueba la descarga, respalda el plugin, vuelve a compilar Vencord y deshace todo si algo falla.",
    restartRequired: "Es necesario reiniciar",
    restartNow: "Reiniciar ahora",
    restartExplain: "La versión {installed} está instalada. {app} sigue usando {running} hasta que lo reinicies.",
    versionState: "Cargada: {running} · Instalada: {installed}",
    alreadyRunning: "Ya hay una instalación en curso.",
    buildMismatch: "Los archivos del plugin y la compilación no coinciden. Elige «Reparar» para compilarlo de nuevo.",
    notConfirmed: "La compilación no contiene la versión {version}."
};

export default es419;
