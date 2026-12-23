# DEEPCRAFT

Protótipo multiplayer de trivia e escavação para Minecraft Java Edition.

## Requisitos
- Node.js 20 ou superior (recomendado Node.js 22 LTS ou mais recente)
- npm
- Acesso à internet para partidas entre dispositivos e carregamento do Socket.IO/skins.

## Executar
1. Extraia o ZIP.
2. Abra um terminal dentro da pasta `deepcraft`.
3. Execute `npm install`.
4. Execute `npm start`.
5. Abra `http://localhost:3000`.

Para jogar com outra pessoa na mesma rede, use o IP local do computador no lugar de `localhost`.
Para jogar pela internet, publique o projeto em um host Node.js com suporte a WebSocket e HTTPS.

## O que já funciona
- Salas multiplayer por código via Socket.IO.
- Até 12 jogadores por sala.
- 20 perguntas por partida e 10 segundos por pergunta.
- Seleção de respostas com autocomplete contextual.
- Raridade calculada exclusivamente dentro da sala.
- Pontuação calculada no servidor.
- Revelação simultânea ou individual (apresentação em sequência visual).
- Escavação acumulada, placar e resultado final.
- Efeitos sonoros sintetizados via Web Audio.
- Avatar de cabeça por nickname via Minotar.

## Limitações desta primeira versão
- O catálogo inicial é curado e expansível, mas ainda não é uma importação integral do minecraft-data.
- A seleção de perguntas evita as últimas perguntas usadas na mesma sala e favorece variedade de categorias; histórico persistente entre reinicializações ainda não está implementado.
- As skins usam serviço de avatar de terceiros e o nickname não autentica a propriedade da conta.
- O jogo precisa de um servidor Node.js hospedado para multiplayer entre redes diferentes. O HTML sozinho não hospeda partidas.
- A profundidade é apresentada em blocos acumulados; a arte do poço é uma primeira representação visual e será refinada.
- A modalidade individual revela os jogadores em sequência visual, mas todos os resultados já foram calculados no servidor.

## Próximas melhorias recomendadas
1. Importação versionada e licenciada de dados Java do PrismarineJS minecraft-data.
2. Banco PostgreSQL para histórico global de perguntas e estatísticas.
3. Persistência/reconexão de jogadores no meio da partida.
4. Testes automatizados de pontuação, tempo e validação.
5. Renderização mais rica do poço e animações por camada.
6. Controles individuais de volume e música ambiente.
