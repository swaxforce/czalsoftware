<div align="center">

# 🧰 Kulüp Envanter Sistemi

**Full-stack inventory platform for university student clubs.**

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.128-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![QR](https://img.shields.io/badge/QR-Inventory-111827?style=for-the-badge)

</div>

---

## 🎯 About

A web platform for organizing club equipment and shared materials, with authentication, inventory workflows and QR infrastructure.

### Stack

**Frontend:** React, TypeScript, Vite, Vitest, QRCode React  
**Backend:** FastAPI, SQLAlchemy, Alembic, Pydantic Settings, PostgreSQL / SQLite, JWT

## 🏗️ Architecture

```text
React + TypeScript → FastAPI → SQLAlchemy/Alembic → Database
                         ├─ Authentication
                         ├─ Authorization
                         ├─ Inventory
                         └─ Member management
```

## 🚀 Development

### Backend
```bash
cd backend
python -m venv .venv
.venv\\Scripts\\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Checks: `npm run build`, `npm run lint`, `npm test`

See **DEPLOYMENT.md** and **.env.example** for deployment/configuration details.

## 🗺️ Roadmap

- [x] Full-stack foundation
- [x] Authentication foundation
- [x] Inventory management foundation
- [x] QR infrastructure
- [x] Deployment documentation
- [ ] Advanced member profiles
- [ ] Richer QR workflows
- [ ] Mobile application
- [ ] Reporting and audit history

## 🔒 Security

Keep secrets in environment variables. Never commit real credentials, tokens or production database URLs.

---

<div align="center">Built for practical student-club operations.</div>
