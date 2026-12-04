# Implantação: Sistema de Imobiliária (Web4)

O sistema tem três partes que rodam na mesma máquina e sobem nesta ordem:

| Ordem | Parte | Tecnologia | Porta | Pasta |
| --- | --- | --- | --- | --- |
| 1 | Banco de dados | MySQL/MariaDB (XAMPP), banco `restaurante` | 3306 | `backend/banco/` |
| 2 | API REST | Java 17, Spring Boot, Spring Security + JWT, JPA/Hibernate | 8080 | `backend/` |
| 3 | Site | React 19 + Vite, React Router, Axios | 5173 | `frontend/` |

---

## 0. Pré-requisitos

| Programa | Versão mínima | Como conferir |
| --- | --- | --- |
| Java JDK | 17 | `java -version` |
| XAMPP (MySQL/MariaDB) | qualquer recente | painel do XAMPP |
| Node.js | 20 | `node -v` |
| Git | qualquer | `git --version` |

O Maven não precisa ser instalado: o projeto traz o Maven Wrapper (`mvnw`), que baixa as dependências na primeira execução (precisa de internet).

Baixe o código:

```bash
git clone https://github.com/miothduio/ProjetoImobiliaria.git
cd ProjetoImobiliaria
```

---

## 1. Banco de dados

As tabelas são criadas sozinhas pelo Hibernate quando a API sobe. Importar o SQL serve para trazer os dados iniciais (bairros, tipos, usuários e imóveis de exemplo).

1. No painel do XAMPP, clique em **Start** no MySQL.
2. Acesse `http://localhost/phpmyadmin` e crie o banco **`restaurante`** (agrupamento `utf8mb4_general_ci`).
3. Com o banco selecionado, vá em **Importar** e escolha `backend/banco/restaurante.sql`.

Pelo terminal, sem phpMyAdmin:

```bash
mysql -u root -e "CREATE DATABASE restaurante"
mysql -u root restaurante < backend/banco/restaurante.sql
```

A API se conecta em `localhost:3306` com usuário `root` e senha vazia (padrão do XAMPP). Se o seu MySQL tiver senha, ajuste em `backend/src/main/resources/application.properties`:

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/restaurante
spring.datasource.username=root
spring.datasource.password=
```

---

## 2. Backend (API na porta 8080)

> **Atenção:** inicie a API **de dentro da pasta `backend/`**. É ali que ela lê o `.env` e grava as pastas `uploads/` e `contratos/`.

1. Crie o arquivo de segredos a partir do modelo:

   ```bash
   cd backend
   cp .env.example .env
   ```

2. Preencha o `.env`. Sem ele a API sobe normalmente; só o envio de e-mail fica desligado.

   | Variável | Obrigatória | O que é |
   | --- | --- | --- |
   | `MAIL_USERNAME` | só para e-mail | usuário SMTP do Mailgun (`postmaster@sandboxXXXX.mailgun.org`) |
   | `MAIL_PASSWORD` | só para e-mail | senha SMTP do Mailgun |
   | `EMAIL_IMOBILIARIA` | só para e-mail | caixa que recebe o "Entrar em contato" do site |
   | `JWT_SECRET` | não | chave que assina os tokens; tem valor padrão para desenvolvimento, troque em produção |
   | `FRONT_URL` | não | endereço do site usado nos links dos e-mails (padrão `http://localhost:5173`) |

3. Inicie a API:

   ```bash
   ./mvnw spring-boot:run        # Windows: mvnw.cmd spring-boot:run
   ```

4. Espere a mensagem `Started DemoApplication` no console. Na primeira vez o Maven baixa as dependências, o que leva alguns minutos.

### Usuários criados automaticamente

Ao subir, a API cria estes usuários se ainda não existirem. Para não criar o corretor e o cliente de demonstração, use `app.demo.criar-usuarios=false` no `application.properties`.

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Administrador | `admin@admin.com` | `admin123` |
| Corretor | `corretor@imobiliaria.com` | `corretor123` |
| Cliente | `cliente@imobiliaria.com` | `cliente123` (nome para assinar contrato: **Cliente Demonstração**) |

### Pastas que a API cria

- `backend/uploads/`: fotos dos imóveis, servidas publicamente.
- `backend/contratos/`: PDFs dos contratos. É privada e fica fora do Git; o arquivo só sai por `GET /contratos/{id}/pdf`, com token.

### E-mail pelo Mailgun

O "Entrar em contato" e o aviso de contrato aprovado saem pelo SMTP do Mailgun. No plano sandbox, cadastre o `EMAIL_IMOBILIARIA` em *Sending › Domain settings › Authorized Recipients* e confirme o convite que chega nessa caixa; sem isso o Mailgun recusa o envio. Ao subir, o console mostra `>>> E-mail configurado…` ou `>>> E-MAIL DESATIVADO…`, com o caminho onde procurou o `.env`.

---

## 3. Frontend (site na porta 5173)

Com a API no ar, abra outro terminal:

```bash
cd frontend
npm install      # só na primeira vez
npm run dev
```

Acesse **http://localhost:5173**. A vitrine deve carregar os imóveis do banco. Se aparecer "Não foi possível conectar ao servidor", a API não está rodando.

Para apontar o site para outro endereço de API, copie `frontend/.env.example` para `frontend/.env.local` e ajuste:

| Variável | Padrão | O que é |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:8080` | endereço da API |
| `VITE_EMAIL_IMOBILIARIA` | `contato@imobiliaria.com.br` | e-mail do link alternativo "abrir no seu programa de e-mail" |

Se o site for servido de outra origem (outra porta ou domínio), inclua-a em `app.cors.origens` no `application.properties` da API, separando por vírgula.

### Versão de produção

```bash
npm run build      # gera frontend/dist/
npm run preview    # confere a build em http://localhost:4173
```

A pasta `dist/` é um site estático: pode ser publicada em qualquer servidor web, desde que todas as rotas devolvam o `index.html` (o React Router cuida das URLs).

---

## 4. Verificação

### Teste automático da API

Cria e apaga os próprios dados e marca ✓ ou ✗ em cada verificação:

```bash
cd frontend
npm run testar:api
# se a API usa um JWT_SECRET próprio:
JWT_SECRET=... npm run testar:api
```

Cobre login, rotas públicas, 401 sem token ou com token inválido, 403 para perfil sem permissão, CRUD de imóveis e usuários, CORS e o fluxo completo de oferta, aceite, contrato, aprovação e assinatura. Para testar à mão, importe `backend/insomnia-testes-jwt.json` no Insomnia.

### Roteiro manual (5 minutos)

1. **Cliente** (`cliente@imobiliaria.com`): abre um imóvel disponível › **Fazer oferta**.
2. **Corretor** (`corretor@imobiliaria.com`): Painel › Ofertas › **Aceitar** › **Preparar contrato**.
3. **Administrador** (`admin@admin.com`): Painel › Contratos › **Aprovar**. O cliente recebe e-mail, se o Mailgun estiver configurado.
4. **Cliente**: Minha área › Contratos › **Assinar** (marca "li e concordo" e digita **Cliente Demonstração**).
5. Na vitrine, o imóvel aparece como "Indisponível no momento" e as outras ofertas dele foram recusadas.

---

## 5. Problemas comuns

| Sintoma | Causa provável | Solução |
| --- | --- | --- |
| `Communications link failure` ao subir a API | MySQL desligado | dê Start no MySQL do XAMPP |
| `Unknown database 'restaurante'` | banco não criado | crie o banco `restaurante` (passo 1) |
| `Port 8080 was already in use` | outro programa na porta | feche o outro processo, ou use `server.port=8081` e ajuste `VITE_API_URL` |
| Site mostra "Não foi possível conectar ao servidor" | API fora do ar ou endereço errado | suba a API e confira `VITE_API_URL` |
| Erro de CORS no console do navegador | site aberto numa origem não liberada | adicione a origem em `app.cors.origens` |
| Login some sozinho e volta para `/login` | token venceu (2 h) ou `JWT_SECRET` mudou | entre de novo |
| `>>> E-MAIL DESATIVADO` no console | `.env` ausente ou API iniciada fora de `backend/` | crie o `.env` e rode a API de dentro de `backend/` |
| Mailgun recusa o envio | destinatário não autorizado no sandbox | cadastre em Authorized Recipients e confirme o convite |
| Fotos não aparecem | API iniciada fora de `backend/` | rode de dentro de `backend/`, onde fica `uploads/` |
