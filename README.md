# FinTrack API 📊

Personal finance REST API with JWT authentication, and bank statement import. It finds the charges people miss.

**Live demo: https://fintrack-spring.vercel.app** ([API page](https://fintrack-spring.vercel.app/swagger-ui.html)). It is the same application with an in-memory database, so demo accounts disappear when the server sleeps (about 5 minutes without visitors). Do not enter real data.

![Java](https://img.shields.io/badge/java-%23ED8B00.svg?style=for-the-badge&logo=openjdk&logoColor=white) 
![Spring](https://img.shields.io/badge/spring-%236DB33F.svg?style=for-the-badge&logo=spring&logoColor=white) 
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white) 
![Docker](https://img.shields.io/badge/docker-%230db7ed.svg?style=for-the-badge&logo=docker&logoColor=white) 
![AWS](https://img.shields.io/badge/AWS-%23FF9900.svg?style=for-the-badge&logo=amazon-aws&logoColor=white) 
![GitHub Actions](https://img.shields.io/badge/github%20actions-%232671E5.svg?style=for-the-badge&logo=githubactions&logoColor=white)

## What it does
Upload a bank statement (CSV) and it points out:
- **Double charges**: the same amount to the same place within a day. Places where that happens often, such as a metro, are treated as a habit.
- **Price rises**: a monthly payment that now costs more, with both prices.
- **Unusual amounts**: three times what you normally pay *at that place*, or for that kind of place. Rent is compared with rent.
- **New and large**: a first payment far above your normal spending.
- **Monthly payments**: everything you pay at a steady price each month, and what it costs a year.

It is also a full REST API: accounts with JWT login, transactions, category totals per month, and deletion of an account with everything in it. Each user sees only their own data.

### How the statement is read
It finds the table by its column names, so address lines above it are fine. It accepts commas, tabs, semicolons or bars; one amount column or separate withdrawal and deposit columns; and dates written day first. Uploading the same period again adds nothing. Rows it cannot read are counted and reported.

## Quick Start
1. **Clone & Environment**:
   ```bash
   git clone https://github.com/aryan9-6-5/fintrack.git
   cp .env.example .env # Set your JWT_SECRET (min 32 chars)
   ```
2. **Launch Containers**:
   ```bash
   docker-compose up --build
   ```
3. **Explore API**:
   Open [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html) locally.

## Try the API
```bash
curl -X POST localhost:8080/api/auth/register -H 'Content-Type: application/json' -d '{"email":"me@example.com","password":"at-least-8"}'
curl -X POST localhost:8080/api/statements -H "Authorization: Bearer $TOKEN" -H 'Content-Type: text/csv' --data-binary @src/main/resources/static/sample.csv
curl localhost:8080/api/insights -H "Authorization: Bearer $TOKEN"
```

## Architecture
Following a clean, feature-centric package structure:
```text
com.fintrack
├── auth         # Registration, user management, and JWT generation
├── transaction  # Core financial logic, CRUD, and summary queries
├── statement    # Reads bank CSV files
├── insight      # Rules that find payments worth a second look
├── account      # Deletes an account and its data
├── fraud        # The three-times rule used when one payment is added
├── common
│   ├── security # Spring Security 6 config and JWT filters
│   ├── exception# Global error handling and shared DTOs
│   └── config   # OpenAPI/Swagger and Spring configs
```

## Running Tests
Ensure high reliability with the JaCoCo coverage gate (80% minimum):
```bash
mvn clean test jacoco:report
```
Access the report at `target/site/jacoco/index.html`.

## Deployment
- **Demo**: `Dockerfile.vercel` runs on Vercel with the `demo` profile (H2 in memory, no database server). Every push to `main` deploys it.
- **With a real database**: `Dockerfile` and `docker-compose.yml` use PostgreSQL. It ran on AWS EC2 until that server was turned off. The `prod` profile checks the tables but does not create them, so create them first.
- **Checks**: GitHub Actions runs the tests, builds the demo image and calls it (`scripts/smoke.sh`).
- **Health**: `/actuator/health`

## Known limits
- The rules were tested on hand-written cases and one made-up statement, not on real people's statements. How often they are right on real data is not known yet.
- CSV and text files only. PDF and Excel statements are refused with a message.
- Categories come from a list of words, so many shops land in "Other".
- Without a debit or credit mark, a list with no minus signs is read as spending only.
- Spring Boot 3.5.16 is the last free 3.x release. Moving to 4.x is the next upgrade.
- A database from before statements existed needs one line: `UPDATE transactions SET occurred_on = CAST(created_at AS date) WHERE occurred_on IS NULL;`
