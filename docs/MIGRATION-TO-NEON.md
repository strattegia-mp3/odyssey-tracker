# Migração do Supabase para o Neon

Este projeto usa PostgreSQL e Prisma, sem extensão, função ou autenticação proprietária do Supabase. A troca de provedor preserva o schema e, quando necessário, os dados dos usuários, fontes e importações.

> Mantenha o projeto Supabase ativo até validar completamente o Neon em produção. Não remova nem altere o banco de origem durante este processo.

## 1. Criar o banco de destino

1. Crie uma conta e um projeto em [Neon](https://console.neon.tech).
2. Escolha a região mais próxima da sua hospedagem (por exemplo, a região da Vercel).
3. No painel do Neon, copie duas URLs de conexão:
   - **Pooled connection**: host com `-pooler`; será a `DATABASE_URL` da aplicação.
   - **Direct connection**: host sem `-pooler`; será a `DIRECT_URL` para Prisma, `pg_dump` e `pg_restore`.
4. Atualize apenas o arquivo local `.env.local` primeiro. Preserve `AUTH_SECRET`, `AUTH_URL`, SMTP e as chaves das integrações.

```env
DATABASE_URL="postgresql://...-pooler.../neondb?sslmode=require"
DIRECT_URL="postgresql://.../neondb?sslmode=require"
```

Não envie essas URLs para o GitHub ou para conversas: elas contêm a senha do banco.

## 2. Escolher o caminho de migração

### Banco sem dados importantes

Para criar um banco limpo no Neon, configure as duas URLs e execute:

```powershell
npm run db:migrate:deploy
npm run db:generate
npm run db:migrate:status
```

Isso cria todas as tabelas a partir das migrations versionadas no repositório.

### Preservar dados do Supabase

Use este caminho se quiser manter usuários, contas, fontes ListenBrainz, históricos importados e métricas atuais.

Antes de começar, instale as ferramentas de linha de comando do PostgreSQL e confirme que `pg_dump --version` e `pg_restore --version` funcionam no PowerShell.

Em uma sessão temporária do PowerShell, defina as URLs **direct** de origem e destino. Não use URL pooled para exportar ou restaurar:

```powershell
$env:ODYSSEY_SOURCE_DATABASE_URL = "<URL direct do Supabase>"
$env:ODYSSEY_TARGET_DATABASE_URL = "<URL direct do Neon>"
```

Faça uma cópia lógica do Supabase e restaure no Neon:

```powershell
pg_dump --format=custom --no-owner --no-acl --dbname=$env:ODYSSEY_SOURCE_DATABASE_URL --file="odyssey-supabase.backup"
pg_restore --no-owner --no-acl --dbname=$env:ODYSSEY_TARGET_DATABASE_URL "odyssey-supabase.backup"
```

O arquivo `odyssey-supabase.backup` contém dados de usuários e deve permanecer apenas em local seguro. Ele não é necessário no repositório e já deve ser removido manualmente após a confirmação da migração.

Em seguida, deixe `.env.local` apontando para o Neon e valide o estado do Prisma:

```powershell
npm run db:generate
npm run db:migrate:status
```

Não use `prisma migrate deploy` antes do restore, pois o backup já inclui as tabelas e o histórico `_prisma_migrations`. Se o status apontar migrations pendentes, execute `npm run db:migrate:deploy` somente depois de conferir a mensagem.

## 3. Validar localmente

Execute as verificações abaixo com o Neon configurado no `.env.local`:

```powershell
npm run type-check
npm run build
```

Depois, inicie `npm run dev` e valide:

1. Login por magic link ou sessão local.
2. Abertura do dashboard com as métricas existentes.
3. Conexão, prévia e importação de um perfil ListenBrainz.
4. Persistência dos dados depois de recarregar a página.

## 4. Trocar a produção

1. No projeto da Vercel, substitua `DATABASE_URL` pela URL pooled do Neon e `DIRECT_URL` pela URL direct.
2. Faça um novo deploy.
3. Repita o teste de login, dashboard e importação no domínio de produção.
4. Mantenha o Supabase como contingência por alguns dias. Só então encerre o projeto antigo e destrua backups locais que não sejam mais necessários.

## Diagnóstico rápido

- **Erro de SSL**: confirme `?sslmode=require` nas duas URLs do Neon.
- **Timeout ou muitas conexões na Vercel**: confirme que `DATABASE_URL` usa o endpoint pooled (`-pooler`).
- **Erro de migration/dump/restore**: confirme que `DIRECT_URL` usa o endpoint sem `-pooler`.
- **Dados ausentes após restore**: não aponte a aplicação para o Neon até conferir o resultado de `npm run db:migrate:status` e as tabelas pelo Prisma Studio.
