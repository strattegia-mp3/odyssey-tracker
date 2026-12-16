# Odyssey.fm

Uma aplicação de portfólio para transformar histórico de escuta em métricas de faixas épicas: músicas com 8 minutos ou mais.

O fluxo principal é baseado em perfis públicos do ListenBrainz: sem token da plataforma, sem controle da reprodução e com importação de histórico retomável. Spotify e Last.fm continuam disponíveis como integrações opcionais do projeto.

## Principais recursos

- Login OAuth via ListenBrainz/MusicBrainz ou magic link (quando SMTP está configurado).
- Prévia pública de perfil e conexão de fonte ListenBrainz.
- Importação paginada: até 5.000 escutas por ação, com checkpoint persistido.
- Dashboard de faixas, artistas, linha do tempo e tempo total de escuta épica.
- Tema claro/escuro, interface responsiva e suporte a PT-BR/EN.
- Política de privacidade, sitemap, robots e metadados sociais.

## Stack

- Next.js 16 + React 19 + TypeScript
- Prisma 7 + PostgreSQL
- Auth.js / NextAuth
- Tailwind CSS 4 + Framer Motion
- ListenBrainz API, Spotify API e Last.fm API

## Desenvolvimento local

~~~bash
npm ci
Copy-Item .env.example .env.local
npx prisma migrate deploy
npx prisma generate
npm run dev
~~~

Abra http://localhost:3000.

## Variáveis de ambiente

Consulte .env.example. Para a experiência mínima baseada em ListenBrainz, configure:

~~~env
DATABASE_URL=postgresql://...
AUTH_SECRET=uma_chave_aleatoria_segura
AUTH_URL=http://localhost:3000
AUTH_TRUST_HOST=true
~~~

Para habilitar contas recuperáveis por e-mail:

~~~env
EMAIL_SERVER=smtp://usuario:senha@smtp.seu-provedor.com:587
EMAIL_FROM="Odyssey.fm <contato@seu-dominio.com>"
~~~

Uma caixa de entrada Duck.com recebe mensagens, mas não é um relay SMTP para envio. Configure um provedor SMTP autenticado e um remetente verificado; para porta 465 use `smtps://`, para 587 use `smtp://` com STARTTLS.

Para o login principal, registre uma aplicação confidencial em [MusicBrainz Applications](https://musicbrainz.org/account/applications) e cadastre exatamente o callback do ambiente:

~~~env
LISTENBRAINZ_CLIENT_ID=...
LISTENBRAINZ_CLIENT_SECRET=...
# https://seu-dominio/api/auth/callback/listenbrainz
~~~

O MusicBrainz compara o `redirect_uri` literalmente. Para usar o Caddy local
deste repositório, configure os dois valores abaixo no `.env.local` e cadastre
no MusicBrainz o callback **exatamente** como está, sem barra final:

~~~env
NEXT_PUBLIC_APP_URL=https://odyssey.local
AUTH_URL=https://odyssey.local
# Redirect URI cadastrado no client ID acima:
# https://odyssey.local/api/auth/callback/listenbrainz
~~~

Se a mesma aplicação OAuth também for usada na Vercel, use um segundo client
OAuth para produção, pois cada client ID precisa apontar para o seu próprio
redirect URI cadastrado.

O fluxo usa a identidade OAuth do MusicBrainz, que é a identidade usada pelo ecossistema ListenBrainz. Spotify não é mais um método de login.

## Deploy na Vercel

1. Suba o repositório para GitHub.
2. Importe-o na Vercel como projeto Next.js.
3. Crie um banco PostgreSQL no Neon e registre DATABASE_URL e DIRECT_URL. Use a URL pooled para a aplicação e a URL direct para migrations.
4. Copie as variáveis de .env.example para **Production** na Vercel. Não use prefixo NEXT_PUBLIC_ em segredos.
5. Configure o SMTP e um remetente verificado para ativar magic links.
6. No banco de produção, aplique:

   ~~~bash
   npx prisma migrate deploy
   ~~~

7. Defina NEXT_PUBLIC_APP_URL e AUTH_URL com o domínio final da aplicação.
8. Faça um teste completo: magic link → fonte ListenBrainz → importação → dashboard.

## Migração do Supabase para o Neon

O Odyssey não depende de recursos proprietários do Supabase. Consulte o roteiro seguro em [docs/MIGRATION-TO-NEON.md](docs/MIGRATION-TO-NEON.md) para migrar os dados existentes ou iniciar um banco limpo.

## Validação

~~~bash
npm run lint
npm run type-check
npm run build
~~~

## Limitações atuais

- A duração depende dos metadados presentes na escuta importada; somente faixas com duração confirmada entram nas métricas épicas.
- A importação por API é intencionalmente feita em lotes. Perfis muito grandes exigem continuar mais de uma vez.
- Sessões locais sem magic link não podem ser recuperadas após limpar os cookies.

## Licença

Projeto de portfólio. Defina uma licença explícita antes de receber contribuições externas.
