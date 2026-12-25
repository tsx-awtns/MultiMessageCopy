# MultiMessageCopy: Política de Privacidade

Versão 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Este documento explica com quais dados o MultiMessageCopy trabalha, para onde eles vão e como você os exclui. Ele descreve o que o código-fonte publicado faz.

## O que este documento abrange

O MultiMessageCopy é um projeto de código aberto publicado por Eiris no GitHub. Ele tem duas partes: o plugin, que funciona dentro do Discord, Vesktop, Equibop ou do seu navegador, e o instalador para Windows com seus scripts do PowerShell.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git e o registro npm pertencem a outros. Eles tratam dados de acordo com as próprias regras, e este documento não fala por eles.

O MultiMessageCopy não tem servidor nem conta próprios. Ele não contém publicidade, análise de uso nem rastreamento e não envia suas mensagens ou configurações ao projeto.

## O que o plugin lê no Discord

O plugin só trabalha com mensagens que sua conta do Discord já pode ver. Ele as lê quando você seleciona, copia, salva como imagem ou exporta, ou quando abre uma dessas janelas. Isso pode incluir:

- o texto das mensagens, o horário, edições, respostas, mensagens encaminhadas, mensagens fixadas e links
- nomes, nomes de exibição, apelidos do servidor, IDs de usuário e avatares das pessoas do chat
- nomes e IDs do chat ou canal, do servidor e dos cargos mencionados
- anexos, imagens, vídeos, figurinhas, emojis e prévias de links
- reações com suas quantidades, e enquetes com as respostas e o número de votos. O plugin não lê quem reagiu ou votou.
- seu próprio ID de usuário, para marcar suas mensagens em uma exportação

Mensagens mais antigas são carregadas pelo aplicativo do Discord com seu login normal do Discord. O plugin não lê nem salva sua senha ou seu token de login.

A finalidade é sempre a função que você iniciou. As mensagens selecionadas ficam na memória até você sair da seleção, fechar a janela ou encerrar o aplicativo.

## O que é salvo no seu dispositivo

- Configurações do plugin: suas escolhas, por exemplo formato, cores, idioma e se os nomes ficam ocultos. O mod do cliente, Vencord ou Equicord, as salva junto com suas outras configurações. As palavras que você digita para ocultar não são salvas.
- Última exportação: para cada chat que você exportou por completo, o ID do canal, o ID da mensagem mais recente e o horário. Isso torna possível "Novas desde". Nenhum texto de mensagem é salvo ali.
- Área de transferência: o que você copia vai para a área de transferência do seu sistema. O Windows pode manter um histórico dela ou sincronizá-la, se você ativou isso.
- Arquivos exportados: são salvos onde você escolher. O MultiMessageCopy não mantém uma lista deles e nunca os exclui.
- Arquivos temporários no computador: cada exportação é gravada primeiro em uma pasta cujo nome começa com mmc-work-export. Ela pode conter as mensagens, a mídia e os arquivos prontos dessa exportação em formato legível. Ela é removida quando você fecha a exportação concluída, quando cancela e quando a exportação falha. Depois de uma falha do aplicativo, a próxima exportação a remove. Dados excluídos podem permanecer em uma unidade até serem sobrescritos. O atualizador antigo em PowerShell usa uma pasta que começa com mmc-update.

## Quando dados saem do seu dispositivo

Nem tudo é local. Existem estas conexões:

- Discord (discord.com): carregamento de mensagens mais antigas para "Selecionar tudo" e para exportações. O Discord vê qual canal é solicitado, como quando você rola um chat para cima.
- Servidores de mídia do Discord (cdn.discordapp.com, media.discordapp.net e semelhantes): download de arquivos se você ativar o download de mídia, e de imagens para criar PDF e imagens.
- GitHub (github.com, api.github.com, raw.githubusercontent.com e seus servidores de download): a verificação de atualizações quando o aplicativo inicia, se estiver ativada, e sempre que você abre as configurações do plugin ou procura atualizações. As atualizações e o instalador também são baixados de lá.

Todo servidor ao qual você se conecta vê seu endereço IP, o horário e detalhes técnicos como o nome do programa. O MultiMessageCopy não acrescenta nomes, conteúdo de mensagens nem identificador próprio às solicitações ao GitHub. O GitHub mostra ao projeto quantas vezes um arquivo foi baixado, mas não por quem.

Um arquivo HTML exportado também pode contatar o Discord: se você não baixou a mídia, seu navegador carrega as imagens dos servidores do Discord quando alguém abre o arquivo. Arquivos PDF, Word e Excel e exportações com mídia baixada contêm suas imagens ou apenas links.

## Mensagens de outras pessoas

Uma exportação ou cópia geralmente contém dados pessoais de outras pessoas. Você decide o que salvar, onde guardar e a quem entregar, e é responsável por isso. Dependendo de onde você mora e de como usa, podem valer a proteção de dados, os direitos autorais, a confidencialidade e os termos do Discord.

- Exporte só o que precisar e exclua quando não precisar mais.
- Pergunte às pessoas envolvidas antes de repassar ou publicar as mensagens delas.
- As exportações não são protegidas por senha. Os arquivos HTML são criptografados para que alterações sejam percebidas, mas a chave está no arquivo. Qualquer pessoa que tenha um arquivo pode lê-lo.

## Ocultar nomes

"Ocultar nomes" substitui nomes conhecidos, IDs, avatares, links do Discord e nomes de arquivos, além das palavras que você adicionar. Funciona no seu dispositivo, antes que qualquer coisa seja copiada ou salva.

É uma ajuda, não uma garantia de anonimato. Apelidos que o plugin não conhece, nomes muito curtos, o estilo de escrita, horários, imagens, outros links e o próprio conteúdo ainda podem mostrar quem é alguém. Sempre confira o resultado antes de compartilhar.

## Instalador e atualizações

O instalador e os scripts não leem mensagens do Discord. Eles procuram Discord, Vesktop, Equibop, navegadores, pastas de código-fonte e ferramentas de compilação no seu computador: em pastas conhecidas, entre os programas em execução e na lista de programas instalados do Windows. O resultado fica no seu computador.

- GitHub: a versão mais recente do MultiMessageCopy e seus arquivos, o código-fonte do Vencord ou Equicord, também quando você pede que o instalador busque a versão mais recente deles, e o programa com que esses projetos conectam o Discord à compilação deles.
- Registro npm (registry.npmjs.org): pnpm e os pacotes de que Vencord ou Equicord precisam para a compilação. A própria compilação pode carregar outros arquivos que esses projetos pedem.
- nodejs.org e GitHub: cópias privadas do Node.js e do Git, somente se faltarem ou não servirem e somente depois que você concordar.
- GitHub e nodejs.org: as versões mais recentes do Vencord, Equicord, Vesktop, Equibop, Git e Node.js, quando o instalador é iniciado, quando você procura de novo ou adiciona uma pasta e depois que uma tarefa termina, por exemplo após uma atualização bem-sucedida. Ele consulta somente o que encontrou neste computador.

O instalador guarda seus dados na pasta MultiMessageCopy em %APPDATA% e %LOCALAPPDATA%:

- as pastas de código-fonte, os destinos e as versões que ele instalou, e suas configurações do instalador
- o navegador que você confirmou na configuração do navegador, com uma soma de verificação desse build. O instalador não lê dados do navegador
- registros com as etapas, os caminhos de pastas e as mensagens das ferramentas de compilação. Os caminhos podem conter seu nome de usuário do Windows. Registros com mais de 30 dias são excluídos na próxima vez que o instalador for executado.
- backups da pasta do plugin e do arquivo de configurações em que Vesktop ou Equibop guardam a pasta escolhida. Por padrão, são mantidos os 10 backups mais recentes do plugin de cada instalação.
- cópias dos arquivos que você mesmo alterou em uma pasta do Vencord ou do Equicord, feitas antes de uma atualização dessa pasta. Por padrão, são mantidas as 10 cópias mais recentes de cada pasta.
- um registro de cada alteração: a pasta, os commits e os nomes e somas de verificação dos arquivos que ela altera. Junto com uma cópia da compilação anterior, serve para desfazer uma alteração interrompida. A cópia da compilação é excluída quando a alteração termina ou é desfeita. Das alterações concluídas, são mantidos por padrão os 20 registros mais recentes.
- relatórios de diagnóstico, somente se você salvar um. Nomes de usuário, caminhos de pastas, endereços e nomes dos arquivos que você alterou são omitidos. Um diagnóstico pergunta ao GitHub pela versão mais recente e não envia mais nada.
- uma cópia do instalador, para que o plugin possa iniciá-lo, e as ferramentas de compilação privadas

Registros e backups não contêm mensagens do Discord, e nada disso é enviado.

## Computador e navegador

No computador, downloads de mídia, PDF, imagens e o instalador usam um componente auxiliar que funciona fora da página do Discord. Ele só aceita como endereços os servidores de mídia do Discord e o GitHub.

No navegador não existe esse componente. As configurações e a última exportação ficam no armazenamento do navegador para discord.com ou na extensão, os arquivos são salvos como downloads normais, e PDF, criação de imagens e o instalador não estão disponíveis. Limpar os dados do navegador para discord.com exclui esse armazenamento.

## Por quanto tempo os dados ficam e como excluí-los

- "Privacidade e dados" nas configurações do plugin mostra o que está salvo. Lá você pode excluir as últimas exportações, os registros, os backups e os arquivos temporários.
- "Privacidade e dados" no instalador faz o mesmo com registros, backups, arquivos temporários e ferramentas de compilação privadas.
- Registros de alterações e relatórios de diagnóstico também podem ser excluídos no instalador. Os registros e backups de uma alteração não concluída ficam até você decidir.
- Arquivos exportados, a área de transferência e os downloads ficam até você excluí-los.
- A desinstalação remove a pasta do plugin e compila o mod do cliente sem ele. As configurações do plugin, as últimas exportações, os dados do instalador e a pasta de código-fonte ficam, para que você possa voltar atrás. Depois você pode excluir %APPDATA%\MultiMessageCopy e %LOCALAPPDATA%\MultiMessageCopy.
- Se você ativou uma sincronização na nuvem no Vencord ou Equicord, as configurações do plugin podem fazer parte dela. Você controla isso no mod do cliente.

## Perguntas e alterações

O projeto não recebe suas mensagens, configurações ou exportações, portanto não pode consultá-las, corrigi-las ou excluí-las para você. Para dados mantidos por Discord, GitHub ou outros, entre em contato com eles.

Perguntas sobre o MultiMessageCopy podem ser feitas na página de issues do projeto no GitHub. Essa página é pública, então não publique dados privados nem mensagens nela.

Este documento faz parte do plugin e muda com ele. A versão e a data aparecem no topo, e versões anteriores podem ser lidas no histórico do repositório.

---

Este arquivo é gerado a partir de `privacy/pt-BR.json`. O mesmo texto faz parte do plugin e do instalador e pode ser lido neles sem internet.
