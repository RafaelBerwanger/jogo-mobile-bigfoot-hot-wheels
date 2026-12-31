# Bigfoot Pisa Fundo

Jogo 3D de monster truck para jogar no navegador do celular ou do tablet, feito a partir do carrinho Bigfoot da família. Tem 5 pistas, 4 carros e 3 modos: corrida, show de manobras e passeio livre.

## Rodar

    node tools/serve.js

Abra http://localhost:8200. O jogo não precisa de instalação nem de compilação; a pasta `game/` é o site inteiro.

## Teclado

WASD ou setas dirigem, espaço é o freio de mão (no ar, faz o mortal), Shift é o turbo, C troca a câmera, R volta para a pista, H buzina e P pausa.

## Onde fica cada coisa

- `game/js/config.js`: lista de carros e pistas (comece por aqui para pôr um carrinho novo)
- `game/js/truck.js`: modelo 3D e pinturas
- `game/js/world.js`: relevo, vegetação, estádio e obstáculos
- `game/js/cidade.js`: a pista Avenida Molhada (céu, asfalto com espelho, prédios, postes, guard-rail)
- `game/js/procedural.js`: texturas desenhadas em canvas
- `game/js/physics.js`: suspensão, saltos e batidas
- `game/js/main.js`: telas, controles, rivais, câmera e gráficos
- `game/js/fx.js` e `game/js/audio.js`: poeira, marcas de pneu e sons
- `tools/shot.js` e `tools/touch.js`: testes com Playwright, com o servidor ligado

`tools/assets/` guarda, como referência, os scripts que prepararam texturas e árvores. Eles usam caminhos da máquina original e não rodam direto. Dois passos foram feitos à parte: a limpeza das árvores em `sky_day.jpg` e a junção de `trees.bin` dentro de `trees.json`.

## Créditos

Veja `game/CREDITOS.txt` e `licencas/`. Bigfoot, Hot Wheels e Firestone são marcas dos seus donos; este é um projeto de fã, sem vínculo com elas.
