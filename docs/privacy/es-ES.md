# MultiMessageCopy: Política de privacidad

Versión 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Este documento explica con qué datos trabaja MultiMessageCopy, adónde van y cómo los eliminas. Describe lo que hace el código fuente publicado.

## Qué abarca este documento

MultiMessageCopy es un proyecto de código abierto publicado por Eiris en GitHub. Tiene dos partes: el plugin, que funciona dentro de Discord, Vesktop, Equibop o tu navegador, y el instalador para Windows con sus scripts de PowerShell.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git y el registro de npm pertenecen a otros. Tratan los datos según sus propias normas, y este documento no habla en su nombre.

MultiMessageCopy no tiene servidor ni cuenta propios. No contiene publicidad, analíticas ni rastreo, y no envía tus mensajes ni tus ajustes al proyecto.

## Qué lee el plugin en Discord

El plugin solo trabaja con mensajes que tu cuenta de Discord ya puede ver. Los lee cuando seleccionas, copias, guardas como imagen o exportas, o cuando abres una de estas ventanas. Puede incluir:

- el texto de los mensajes, su hora, ediciones, respuestas, mensajes reenviados, mensajes fijados y enlaces
- nombres, nombres visibles, apodos del servidor, ID de usuario y avatares de las personas del chat
- nombres e ID del chat o canal, del servidor y de los roles mencionados
- archivos adjuntos, imágenes, vídeos, pegatinas, emojis y vistas previas de enlaces
- reacciones con su número, y encuestas con sus respuestas y número de votos. El plugin no lee quién reaccionó ni quién votó.
- tu propio ID de usuario, para marcar tus mensajes en una exportación

Los mensajes más antiguos se cargan a través de la aplicación de Discord con tu inicio de sesión normal. El plugin no lee ni guarda tu contraseña ni tu token de sesión.

La finalidad es siempre la función que has iniciado. Los mensajes seleccionados permanecen en la memoria hasta que sales de la selección, cierras la ventana o terminas la aplicación.

## Qué se guarda en tu dispositivo

- Ajustes del plugin: tus elecciones, por ejemplo el formato, los colores, el idioma y si se ocultan los nombres. El mod del cliente, Vencord o Equicord, los guarda junto con sus otros ajustes. Las palabras que escribes para ocultarlas no se guardan.
- Última exportación: por cada chat que exportaste por completo, el ID del canal, el ID del mensaje más reciente y la hora. Así funciona «Nuevo desde». Ahí no se guarda ningún texto de mensajes.
- Portapapeles: lo que copias va al portapapeles de tu sistema. Windows puede conservar un historial del portapapeles o sincronizarlo si lo activaste.
- Archivos exportados: se guardan donde tú elijas. MultiMessageCopy no lleva ninguna lista y nunca los elimina.
- Archivos temporales en el ordenador: cada exportación se escribe primero en una carpeta cuyo nombre empieza por mmc-work-export. Puede contener los mensajes, los archivos multimedia y los archivos terminados de esa exportación en forma legible. Se elimina cuando cierras la exportación terminada, cuando cancelas y cuando la exportación falla. Tras un cierre inesperado, la elimina la siguiente exportación. Los datos eliminados pueden permanecer en una unidad hasta que se sobrescriben. El actualizador antiguo de PowerShell usa una carpeta que empieza por mmc-update.

## Cuándo salen datos de tu dispositivo

No todo es local. Existen estas conexiones:

- Discord (discord.com): carga de mensajes más antiguos para «Seleccionar todo» y para las exportaciones. Discord ve qué canal se solicita, igual que cuando te desplazas hacia arriba en un chat.
- Servidores multimedia de Discord (cdn.discordapp.com, media.discordapp.net y similares): descarga de archivos si activas la descarga de contenido multimedia, y de imágenes para crear PDF e imágenes.
- GitHub (github.com, api.github.com, raw.githubusercontent.com y sus servidores de descarga): la búsqueda de actualizaciones al iniciar la aplicación, si está activada, y siempre que abres los ajustes del plugin o buscas actualizaciones. Las actualizaciones y el instalador también se descargan de allí.

Cada servidor al que te conectas ve tu dirección IP, la hora y detalles técnicos como el nombre del programa. MultiMessageCopy no añade nombres, contenido de mensajes ni ningún identificador propio a las solicitudes a GitHub. GitHub muestra al proyecto cuántas veces se descargó un archivo, pero no quién lo hizo.

Un archivo HTML exportado también puede contactar con Discord: si no descargaste el contenido multimedia, tu navegador carga las imágenes desde los servidores de Discord cuando alguien abre el archivo. Los archivos PDF, Word y Excel, y las exportaciones con contenido multimedia descargado, contienen sus imágenes o solo enlaces.

## Mensajes de otras personas

Una exportación o una copia suele contener datos personales de otras personas. Tú decides qué guardas, dónde lo conservas y a quién se lo das, y eres responsable de ello. Según dónde vivas y para qué lo uses, pueden aplicarse la protección de datos, los derechos de autor, la confidencialidad y las condiciones de Discord.

- Exporta solo lo que necesites y elimínalo cuando ya no lo necesites.
- Pregunta a las personas afectadas antes de pasar o publicar sus mensajes.
- Las exportaciones no están protegidas con contraseña. Los archivos HTML están cifrados para que se noten los cambios, pero la clave está en el archivo. Cualquiera que tenga un archivo puede leerlo.

## Ocultar nombres

«Ocultar nombres» sustituye los nombres conocidos, ID, avatares, enlaces de Discord y nombres de archivo, además de las palabras que añadas. Funciona en tu dispositivo, antes de copiar o guardar nada.

Es una ayuda, no una garantía de anonimato. Los apodos que el plugin no conoce, los nombres muy cortos, el estilo de escritura, las horas, las imágenes, otros enlaces y el propio contenido pueden seguir revelando quién es alguien. Comprueba siempre el resultado antes de compartirlo.

## Instalador y actualizaciones

El instalador y los scripts no leen mensajes de Discord. Buscan Discord, Vesktop, Equibop, navegadores, carpetas de código fuente y herramientas de compilación en tu ordenador: en carpetas conocidas, entre los programas en ejecución y en la lista de programas instalados de Windows. El resultado se queda en tu ordenador.

- GitHub: la versión más reciente de MultiMessageCopy y sus archivos, el código fuente de Vencord o Equicord, también cuando pides al instalador que obtenga su versión más reciente, y el programa con el que estos proyectos conectan Discord con su compilación.
- Registro de npm (registry.npmjs.org): pnpm y los paquetes que Vencord o Equicord necesitan para su compilación. La propia compilación puede cargar más archivos que pidan estos proyectos.
- nodejs.org y GitHub: copias privadas de Node.js y Git, solo si faltan o no sirven y solo después de que lo aceptes.
- GitHub y nodejs.org: las versiones más recientes de Vencord, Equicord, Vesktop, Equibop, Git y Node.js, cuando se inicia el instalador, cuando vuelves a buscar o añades una carpeta, y después de terminar una tarea, por ejemplo tras una actualización correcta. Solo consulta lo que ha encontrado en este ordenador.

El instalador guarda sus datos en la carpeta MultiMessageCopy de %APPDATA% y %LOCALAPPDATA%:

- las carpetas de código fuente, los destinos y las versiones que instaló, y tus ajustes del instalador
- el navegador que has confirmado en la configuración del navegador, con una suma de comprobación de esa compilación. El instalador no lee datos del navegador
- registros con los pasos, las rutas de carpetas y los mensajes de las herramientas de compilación. Las rutas pueden contener tu nombre de usuario de Windows. Los registros de más de 30 días se eliminan la próxima vez que se ejecuta el instalador.
- copias de seguridad de la carpeta del plugin y del archivo de ajustes en el que Vesktop o Equibop guardan la carpeta elegida. Por defecto se conservan las 10 copias más recientes del plugin de cada instalación.
- copias de los archivos que tú has cambiado en una carpeta de Vencord o Equicord, hechas antes de actualizar esa carpeta. De forma predeterminada se conservan las 10 copias más recientes de cada carpeta.
- un registro de cada cambio: la carpeta, los commits y los nombres y sumas de comprobación de los archivos que cambia. Junto con una copia de la compilación anterior sirve para deshacer un cambio interrumpido. La copia de la compilación se elimina cuando el cambio termina o se deshace. De los cambios terminados se conservan por defecto los 20 registros más recientes.
- informes de diagnóstico, solo si guardas uno. Se omiten los nombres de usuario, las rutas de carpetas, las direcciones y los nombres de los archivos que cambiaste. Un diagnóstico pregunta a GitHub por la versión más reciente y no envía nada más.
- una copia del instalador, para que el plugin pueda iniciarlo, y las herramientas de compilación privadas

Los registros y las copias de seguridad no contienen mensajes de Discord, y nada de esto se envía.

## Escritorio y navegador

En el escritorio, las descargas de contenido multimedia, los PDF, las imágenes y el instalador usan un componente auxiliar que se ejecuta fuera de la página de Discord. Solo acepta como direcciones los servidores multimedia de Discord y GitHub.

En el navegador no existe ese componente. Los ajustes y la última exportación se guardan en el almacenamiento del navegador para discord.com o en la extensión, los archivos se guardan como descargas normales, y los PDF, la creación de imágenes y el instalador no están disponibles. Borrar los datos del navegador para discord.com elimina este almacenamiento.

## Cuánto tiempo permanecen los datos y cómo eliminarlos

- «Privacidad y datos» en los ajustes del plugin muestra qué está guardado. Allí puedes eliminar las últimas exportaciones, los registros, las copias de seguridad y los archivos temporales.
- «Privacidad y datos» en el instalador hace lo mismo con los registros, las copias de seguridad, los archivos temporales y las herramientas de compilación privadas.
- Los registros de cambios y los informes de diagnóstico también se pueden eliminar en el instalador. Los registros y las copias de seguridad de un cambio sin terminar se quedan hasta que decidas.
- Los archivos exportados, el portapapeles y las descargas permanecen hasta que los elimines.
- La desinstalación elimina la carpeta del plugin y compila el mod del cliente sin él. Los ajustes del plugin, las últimas exportaciones, los datos del instalador y la carpeta de código fuente permanecen para que puedas volver atrás. Después puedes eliminar %APPDATA%\MultiMessageCopy y %LOCALAPPDATA%\MultiMessageCopy.
- Si activaste una sincronización en la nube en Vencord o Equicord, los ajustes del plugin pueden formar parte de ella. Eso lo controlas en el mod del cliente.

## Preguntas y cambios

El proyecto no recibe tus mensajes, ajustes ni exportaciones, así que no puede consultarlos, corregirlos ni eliminarlos por ti. Para los datos que tengan Discord, GitHub u otros, dirígete a ellos.

Las preguntas sobre MultiMessageCopy se pueden plantear en la página de incidencias del proyecto en GitHub. Esa página es pública, así que no publiques allí datos privados ni mensajes.

Este documento forma parte del plugin y cambia con él. La versión y la fecha aparecen arriba, y las versiones anteriores se pueden leer en el historial del repositorio.

---

Este archivo se genera a partir de `privacy/es-ES.json`. El mismo texto forma parte del plugin y del instalador, y allí se puede leer sin internet.
