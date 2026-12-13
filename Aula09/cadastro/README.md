# Trabalho IV — Login em Duas Etapas (2FA) com Zod, CQRS e Redis

Implementação do fluxo completo de **cadastro com senha** e **autenticação em duas etapas (2FA)** sobre a arquitetura hexagonal da Aula 09 (`Aula09/cadastro/`), integrando validação de borda e ambiente com **Zod**, separação de escrita/leitura (**CQRS simples**) e armazenamento temporário com operações atômicas no **Redis**.

---

## Como rodar

### 1. Subir o Redis (Docker)

```bash
docker compose up -d                          # Redis em localhost:6379
docker compose exec redis redis-cli monitor   # acompanha cada comando enviado pela API
docker compose exec redis redis-cli           # KEYS *, GET 2fa:..., TTL 2fa:...
```

### 2. Instalar dependências, configurar ambiente e iniciar

```bash
cp .env.example .env
npm install
npm test                    # suíte completa (domínio, schemas, 2FA, relógio falso e HTTP)
npx tsx scripts/race-2fa.ts # demonstração de concorrência contra o Redis real
npm run dev                 # http://localhost:3009
```

---

## Endpoints da API

| Método | Rota               | Corpo / Query / Header                                                       | Respostas |
| ------ | ------------------ | ---------------------------------------------------------------------------- | --------- |
| POST   | `/users`           | `{ name, email, password }`                                                  | `201` · `400` Zod/domínio · `409` e-mail já usado |
| POST   | `/users/verify`    | `{ email, code }`                                                            | `200` · `400` Zod/código errado · `404` · `409` já verificado |
| GET    | `/users`           | `?verified=true\|false&page=1&pageSize=10`                                   | `200 { items, total, page, pageSize }` · `400` query inválida |
| POST   | `/auth/login`      | `{ email, password }`                                                        | `200 { challengeId, expiresIn: 60 }` · `400` Zod · `401` credenciais inválidas ou não verificado |
| POST   | `/auth/2fa/verify` | `{ challengeId, code }`                                                      | `200 { token, expiresIn: 1800 }` · `400` Zod · `401` inválido/expirado/usado · `429` bloqueado (6ª tentativa) |
| GET    | `/me`              | Header `Authorization: Bearer <token>`                                       | `200 { name, email }` · `401` sem token, inválido ou expirado |
| GET    | `/auth/attempts`   | `?email=&status=&page=1&pageSize=10`                                         | `200 { items, total, page, pageSize }` · `400` query inválida |

---

## Discussão Obrigatória

1. **Por que guardar o código de verificação no Redis, e não em uma coluna da tabela de usuários? O que o TTL faz que o banco não faria sozinho?**
   Códigos de 2FA são dados efêmeros de curtíssima duração (60 segundos) e alta rotatividade. Armazená-los no Redis evita escritas e atualizações constantes no banco relacional e aproveita o **TTL nativo (`SET ... EX 60`)**, que invalida e remove automaticamente a chave expirada na memória sem exigir *cron jobs* de limpeza nem comparações manuais de timestamp em consultas SQL.

2. **Por que consumir o código com `GETDEL` e não com um `GET` seguido de um `DEL`?**
   Um `GET` seguido de `DEL` não é uma operação atômica: se duas requisições simultâneas chegarem ao mesmo tempo com o código válido, ambas conseguem ler o desafio no `GET` antes de o primeiro `DEL` ser executado, gerando duas sessões ativas para um código de uso único (condição de corrida). Como o Redis executa comandos em uma única thread de forma sequencial, o **`GETDEL`** lê e remove a chave em uma única instrução atômica — apenas a primeira requisição recebe o desafio e todas as demais recebem `nil`.

3. **Por que a segunda etapa recebe um `challengeId` e não o e-mail do usuário? E por que a primeira etapa responde da mesma forma para "e-mail não existe" e "senha errada"?**
   Receber um `challengeId` aleatório (UUID) na segunda etapa evita trafegar novamente o e-mail do usuário e vincula a verificação exatamente àquela tentativa específica de login. Já responder `401` com exatamente a mesma mensagem (`"E-mail ou senha inválidos"`) tanto para e-mail inexistente quanto para senha incorreta previne ataques de **enumeração de usuários (*user enumeration*)**, impedindo que um atacante descubra quais e-mails possuem conta cadastrada no sistema.

4. **Se o Redis cair, o login deve falhar fechado ou falhar aberto?**
   O login deve **falhar fechado** (nenhum usuário entra enquanto o Redis estiver indisponível). Diferente de um cache de leitura (em que consultar diretamente o banco degrada apenas o tempo de resposta), ignorar o segundo fator quando o Redis cai abriria uma falha crítica de segurança, permitindo acesso à conta apenas com a senha.

5. **Separação entre formato (Zod) e regra de negócio (domínio/aplicação):**
   - *"O código tem 6 dígitos numéricos"*: **Validação de formato (Zod)** na borda HTTP (`/^\d{6}$/`), pois bloqueia entradas malformadas antes de acionar os casos de uso.
   - *"O código expira em 60 segundos"* e *"no máximo 5 tentativas"*: **Regras de negócio**, aplicadas no núcleo da aplicação com apoio das portas `Clock` e `ChallengeStore`.

6. **Por que o armazenamento do desafio de 2FA é uma porta?**
   Diferente de um cache transparente de leitura, o armazenamento do desafio faz parte do fluxo central de autenticação (consumo único atômico, contagem de tentativas e expiração por tempo). Modelá-lo como a porta `ChallengeStore` permite injetar um adaptador em memória (`InMemoryChallengeStore`) acoplado a um relógio falso (`FakeClock`) nos testes automatizados, validando expiração e bloqueios de forma determinística sem depender de Redis rodando nem esperar 60 segundos reais.

---

## Diagrama de Sequência — Fluxo Completo de Login 2FA

```mermaid
sequenceDiagram
    autonumber
    actor Client as Cliente HTTP
    participant API as Express + Zod (Adaptador HTTP)
    participant LoginUC as LoginUser (Command)
    participant VerifyUC as VerifyTwoFactorCode (Command)
    participant MeQ as GetCurrentUser (Query)
    participant Repo as UserRepository / Attempts (Memória)
    participant Redis as Redis (ChallengeStore / SessionStore)
    participant Mail as EmailSender (Console / Nodemailer)

    Client->>API: POST /auth/login { email, password }
    API->>API: loginUserSchema.parse(body)
    API->>LoginUC: execute(input)
    LoginUC->>Repo: findByEmail(email)
    LoginUC->>LoginUC: passwordHasher.compare() + user.verified
    LoginUC->>Redis: SET 2fa:{challengeId} EX 60 & SET 2fa:attempts:{id} EX 60
    LoginUC->>Mail: sendLoginCode(user, code)
    LoginUC->>Repo: record({ status: CODE_SENT })
    LoginUC-->>Client: 200 { challengeId, expiresIn: 60 }

    Client->>API: POST /auth/2fa/verify { challengeId, code }
    API->>API: verifyTwoFactorSchema.parse(body)
    API->>VerifyUC: execute(input)
    VerifyUC->>Redis: INCR 2fa:attempts:{challengeId}
    alt Tentativa > 5
        VerifyUC->>Redis: DEL 2fa:{id} & DEL 2fa:attempts:{id}
        VerifyUC-->>Client: 429 Too Many Attempts
    else Dentro do limite
        VerifyUC->>Redis: GETDEL 2fa:{challengeId} (Consumo atômico)
        VerifyUC->>Redis: SET session:{token} EX 1800
        VerifyUC->>Repo: record({ status: SUCCESS })
        VerifyUC-->>Client: 200 { token, expiresIn: 1800 }
    end

    Client->>API: GET /me (Authorization: Bearer token)
    API->>MeQ: execute(token)
    MeQ->>Redis: GET session:{token}
    MeQ-->>Client: 200 { name, email }
```

---

## Arquitetura Hexagonal e CQRS

```
src/
├── domain/                        ← NÚCLEO: zero dependências externas (sem Express, Zod, Redis ou bcrypt)
│   ├── User.ts                      entidade + validação de nome/e-mail + verificação de cadastro
│   └── errors.ts                    erros de domínio (InvalidCredentialsError, TooManyCodeAttemptsError, etc.)
├── application/
│   ├── ports/
│   │   ├── UserRepository.ts        porta de ESCRITA (entidades)
│   │   ├── UserQueries.ts           porta de LEITURA CQRS (DTOs paginados)
│   │   ├── LoginAttemptRepository.ts porta de ESCRITA do histórico de tentativas
│   │   ├── LoginAttemptQueries.ts   porta de LEITURA CQRS do histórico (?email=&status=&page=&pageSize=)
│   │   ├── ChallengeStore.ts        porta de saída para desafio 2FA (TTL, INCR e consumo atômico GETDEL)
│   │   ├── SessionStore.ts          porta de saída para sessões autenticadas (TTL)
│   │   ├── PasswordHasher.ts        porta de saída para hash/comparação de senha
│   │   ├── Clock.ts                 porta de saída para tempo determinístico
│   │   ├── CodeGenerator.ts         porta de saída para geração de código de 6 dígitos
│   │   └── EmailSender.ts           porta de saída de notificação (sendVerificationCode / sendLoginCode)
│   ├── commands/                  ← ESCRITA: RegisterUser, VerifyUser, LoginUser, VerifyTwoFactorCode
│   └── queries/                   ← LEITURA: ListUsers, GetCurrentUser (GET /me), ListLoginAttempts
├── adapters/
│   ├── http/                        primário (driving): Express + Zod (schemas.ts, authRoutes.ts, userRoutes.ts, errorHandler.ts)
│   ├── redis/                       secundário: RedisChallengeStore (SET EX, INCR, GETDEL) e RedisSessionStore
│   ├── memory/                      secundário: InMemoryDatabase, repositórios, queries e stores para testes
│   ├── security/                    secundário: BcryptPasswordHasher (bcryptjs)
│   ├── clock/                       secundário: SystemClock
│   ├── email/                       secundário: ConsoleEmailSender e NodemailerEmailSender
│   └── code/                        secundário: RandomCodeGenerator
├── config.ts                      ← Zod: valida .env no startup (fail-fast)
└── index.ts                       ← COMPOSITION ROOT único
```