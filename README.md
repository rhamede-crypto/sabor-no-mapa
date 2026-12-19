# Sabor no Mapa

Guia gastronômico de Cajazeiras (PB) para a disciplina Banco de Dados II. Explore restaurantes pela distância, escolha uma cozinha, marque favoritos e cadastre locais em um mapa interativo.

**[Abrir aplicação](https://sabor-no-mapa.onrender.com)** • [Roteiro de apresentação](APRESENTACAO.md) • [Verificar serviços](https://sabor-no-mapa.onrender.com/healthz)

Os oito restaurantes iniciais, inclusive nomes e endereços, são fictícios. As fotos ilustrativas vêm do Unsplash. Os favoritos ficam no navegador. Os cadastros da versão conectada são públicos, incluindo fotos e coordenadas. Evite enviar dados pessoais.

## Experimentar

1. Abra **Filtros** e escolha 500 m. A partir do centro inicial, aparecem Brasa do Sertão e Forno de Pedra entre os exemplos.
2. Desloque o mapa e clique em **Buscar nesta área** para mudar a referência. A localização do dispositivo é opcional.
3. Em **Minha conta**, escolha **Criar conta**. Abra o link de verificação recebido por e-mail e entre novamente. **Esqueci a senha** envia o link de redefinição.
4. Em **Adicionar local**, preencha nome, categoria, preço, endereço e foto. Clique no mapa, arraste o marcador ou digite coordenadas. Clique em **Salvar local**.
5. Em **Meus locais**, abra o cadastro para editar ou excluir. A opção de sair fica em **Minha conta**.

## Executar em casa

Use Node.js 24 e npm. No terminal, dentro da pasta do projeto, execute os comandos abaixo.

```sh
npm ci
npm run demo
```

Abra http://localhost:3000. Essa demonstração usa o armazenamento do navegador, tem um único perfil e dispensa serviços externos para o CRUD. As fotos de exemplo e o mapa precisam de internet. O comando de produção requer as variáveis descritas abaixo.

## Arquitetura

| Parte | Função |
| --- | --- |
| Interface em JavaScript e Leaflet | Monta o mapa, lê o marcador e envia latitude e longitude. Usa os mapas do OpenStreetMap. |
| API HTTP em Node.js | Valida campos, token do Firebase e propriedade do registro. Redimensiona fotos com Sharp e remove metadados. |
| MongoDB Atlas | Guarda os restaurantes e o identificador do proprietário. Executa a busca geográfica no índice 2dsphere. |
| Firebase Authentication | Faz cadastro, verificação de e-mail, login, saída e redefinição de senha. O servidor verifica assinatura, emissor, público, tempo de validade e confirmação do e-mail. |
| Supabase Storage | Armazena o WebP em sabor-fotos. Uma função recebe operações assinadas pelo servidor. A chave administrativa fica no Supabase. |
| Redis Cloud | Reutiliza buscas por centro e raio durante 60 segundos. Uma nova versão de cache invalida consultas anteriores após escritas. |
| Render | Serve a interface e a API no mesmo domínio. |

O MongoDB guarda pontos GeoJSON na ordem **longitude, latitude**. A consulta abaixo devolve os mais próximos primeiro. O mapa usa a ordem inversa. A interface calcula a distância em linha reta pela fórmula de Haversine.

```javascript
db.restaurants.createIndex({ location: "2dsphere" })
db.restaurants.find({
  location: {
    $near: {
      $geometry: { type: "Point", coordinates: [-38.5615, -6.8904] },
      $maxDistance: 500
    }
  }
}).limit(100)
```

### API

| Método e caminho | Resultado |
| --- | --- |
| GET /api/places?lng=-38.5615&lat=-6.8904&radius=500 | Até 100 locais próximos. Raio em metros entre 100 e 50000. |
| GET /api/places?mine=1 | Cadastros próprios, sem limite de distância e sem cache. |
| POST /api/places | Cadastra um local com foto. |
| PUT /api/places/:id | Atualiza um local próprio. Omitir a foto preserva a atual. |
| DELETE /api/places/:id | Remove um local próprio e solicita a exclusão da foto. |
| GET /healthz | Informa o modo e a situação das conexões. |

As operações privadas usam Authorization com Bearer e um ID token do Firebase. O corpo JSON contém name, category, price, address, description, lat, lng e image. A imagem é uma data URL de JPEG, PNG ou WebP. O navegador comprime arquivos de até 10 MB antes da transmissão. O servidor aceita até 1,5 MB antes da conversão e o bucket limita a imagem final a 1 MB.

### Reproduzir a implantação em outro ambiente

1. Copie .env.example para .env, sem publicar o arquivo. Configure MONGODB_URI para um usuário com readWrite apenas em MONGODB_DB. Autorize no Atlas as redes de saída do servidor. Os índices e dados iniciais são criados no primeiro início.
2. Crie um app web no Firebase e ative E-mail/senha em Authentication. Informe FIREBASE_API_KEY e FIREBASE_PROJECT_ID. A API serve a configuração pública do SDK em /api/config. Nenhum segredo administrativo vai ao navegador.
3. Informe REDIS_URL com a conexão do Redis Cloud. Prefira rediss:// quando o plano oferecer TLS. Sem cache, a busca consulta o Atlas e retorna X-Cache igual a BYPASS.
4. Em uma cópia independente, rode `node scripts/key.js` para gerar o par Ed25519. Copie o valor de STORAGE_SIGNING_KEY do arquivo privado .env.storage para o ambiente do servidor. Use sua própria SUPABASE_URL. Nunca publique .env.storage. A troca do par exige republicar a função e atualizar a chave do servidor ao mesmo tempo.
5. Com a CLI do Supabase conectada ao novo projeto, execute `supabase functions deploy fotos --project-ref SEU_ID --no-verify-jwt`. A função valida seu próprio token de 60 segundos por operação, incluindo método, caminho e hash da imagem. O servidor inicializa o bucket público no primeiro acesso. A leitura é pública e as escritas exigem assinatura.
6. Execute `npm run build` e `npm start`. No Render use **Web Service**, Node 24, comando de build `npm ci --include=dev && npm run build`, início `npm start` e verificação `/healthz`. Defina os valores no painel do serviço.

## Verificação

```sh
npm test
npx playwright install chromium
npm run test:e2e
node scripts/smoke.js https://sabor-no-mapa.onrender.com
```

Os testes de domínio e HTTP usam armazenamento simulado. A suíte Playwright exercita a demonstração nas larguras de computador e celular. A última verificação consulta o servidor real, exige um HIT na segunda consulta e verifica a recusa de escrita sem login.

## Limites e créditos

O cache expira em até 60 segundos se a invalidação falhar. Erros na limpeza de fotos podem deixar objetos órfãos, pois não há transação distribuída entre o banco e o armazenamento. O serviço gratuito pode demorar na primeira abertura após um período de inatividade.

Interface com [Leaflet](https://leafletjs.com/), [OpenStreetMap](https://www.openstreetmap.org/copyright), [Lucide](https://lucide.dev/), fontes Manrope e Fraunces via Fontsource e [fotos ilustrativas do Unsplash](https://unsplash.com/license). Projeto desenvolvido com assistência do Codex.

## Teste e proteção do cache

Para conferir o cache isoladamente, inicie um Redis descartável na porta 16379 com `redis-server --bind 127.0.0.1 --port 16379 --save "" --appendonly no`. Em outro terminal, execute `node scripts/check-redis.js`. O teste usa um servidor Redis real e simula apenas o catálogo e as fotos. Não o aponte para um ambiente de produção.

A chave de consulta é calculada com HMAC para não registrar a localização do visitante em texto aberto no Redis. O servidor protege o conteúdo com JWE antes de gravá-lo e valida a chave da consulta ao ler. Cada processo gera chaves locais ao iniciar, por isso o primeiro acesso após uma reinicialização consulta o Atlas. Essa proteção não substitui o TLS da conexão.
