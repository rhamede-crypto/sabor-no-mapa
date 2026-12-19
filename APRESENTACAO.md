# Sabor no Mapa • Roteiro de demonstração

**Banco de Dados II** · [Aplicação](https://sabor-no-mapa.onrender.com) · [Código](https://github.com/rhamede-crypto/sabor-no-mapa)

## Antes de apresentar

- Abra a aplicação com antecedência, pois o plano gratuito pode levar alguns segundos para iniciar.
- Tenha uma conta do aplicativo com e-mail verificado e uma foto de alimento que possa ser publicada. Deixe a foto abaixo de 10 MB.
- Confira [a saúde da API](https://sabor-no-mapa.onrender.com/healthz). Se redis estiver falso, a busca continuará funcionando pelo Atlas. Nesse caso, não apresente a resposta como um acerto de cache.
- Cada integrante deve saber explicar uma alteração real que fez, abrir o respectivo commit e responder sobre a arquitetura completa. O roteiro não atribui trabalho a ninguém.

## Demonstração em seis minutos

| Tempo | Faça na tela | Explique |
| --- | --- | --- |
| 0:00 a 0:45 | Mostre o centro de Cajazeiras e passe o mouse sobre Brasa do Sertão. | A lista e os marcadores representam os mesmos registros. Os oito exemplos iniciais são fictícios. |
| 0:45 a 1:40 | Em Filtros, use 500 m. Selecione Pizza e depois Todas. | Entre os exemplos, Brasa do Sertão e Forno de Pedra estão dentro de 500 m. A distância é em linha reta. O raio é aplicado no Atlas e a cozinha é filtrada no navegador. |
| 1:40 a 2:25 | Abra a conta e entre. Mostre Meus locais. | O Firebase autentica e verifica o e-mail. A API valida o token e usa o identificador do usuário para controlar a escrita. |
| 2:25 a 3:45 | Crie um restaurante com foto, clique no mapa e salve. | O navegador envia a imagem reduzida e o ponto. A API converte a foto para WebP. O Supabase guarda o arquivo. O Atlas guarda a URL e o ponto GeoJSON. |
| 3:45 a 4:35 | Edite a posição. Volte ao mapa e clique em Buscar nesta área. | O índice 2dsphere permite consultar a distância sobre a superfície terrestre. O operador $near ordena pelos locais mais próximos. |
| 4:35 a 5:25 | Abra a aba Rede das ferramentas de desenvolvedor e repita a mesma busca. Inspecione X-Cache na resposta de /api/places. | MISS lê do Atlas e grava uma cópia por até 60 segundos. HIT aproveita essa cópia. BYPASS consulta o banco sem cache. A lista privada tem a marca PRIVATE. |
| 5:25 a 6:00 | Exclua o seu exemplo e repita a busca. Saia da conta. | Cada escrita altera a versão do cache. A busca seguinte usa uma chave nova. Na exclusão, a API também remove a foto do Storage. |

## Perguntas para ensaiar

**Por que usar quatro serviços?** O Atlas responde às consultas espaciais e guarda os dados do negócio. O Firebase mantém as contas. O Storage hospeda arquivos. O Redis reduz leituras repetidas. Essa divisão é um exemplo de persistência poliglota.

**Por que a coordenada começa pela longitude?** O GeoJSON usa a ordem longitude e latitude. O Leaflet recebe latitude e longitude. A inversão aparece em public/domain.js e public/app.js. Trocar a ordem pode produzir um ponto válido em outro continente.

**Quem impede outra pessoa de editar meu restaurante?** A API verifica o token e pesquisa pelo identificador do documento junto ao proprietário. Alterar o formulário ou adivinhar o identificador de um local não concede acesso. Veja src/server.js, src/http.js e src/catalog.js.

**Por que uma foto pode permanecer após exclusão?** MongoDB e Supabase não participam da mesma transação. Se o segundo serviço falhar depois da exclusão no primeiro, a API registra um aviso. Uma melhoria seria uma fila de novas tentativas de limpeza.

**Como testar a indisponibilidade do cache?** Na cópia de desenvolvimento, inicie a API sem REDIS_URL. Compare os resultados com os obtidos pela versão com cache e confira o cabeçalho BYPASS. Evite mudar a configuração da aplicação pública durante a apresentação.

## Arquivos para abrir

- public/domain.js contém a validação, o cálculo de distância e a montagem de $near.
- src/server.js cria índices e valida tokens do Firebase.
- src/catalog.js contém as consultas, a autorização por proprietário e a invalidação do cache.
- src/photos.js e supabase/functions/fotos/index.ts tratam as fotos e as assinaturas de cada operação.
- test/api.test.js e scripts/check-redis.js mostram como reproduzir os testes.
