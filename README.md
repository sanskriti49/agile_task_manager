# ⚡ FLUX Agile — Enterprise Collaborative Project Management Platform

> An enterprise-grade, cloud-native Agile Project Management & Collaboration Platform built with a high-performance **Polyglot Database Architecture** (PostgreSQL + MongoDB), **Direct-to-S3 Presigned Upload Engine** (AWS SDK v3), **Distributed Redis Pub/Sub**, **Socket.io** real-time sync, and a **React 19** frontend.

[![CI/CD Pipeline](https://github.com/sanskriti49/agile_task_manager/actions/workflows/ci.yml/badge.svg)](https://github.com/sanskriti49/agile_task_manager/actions)
[![License: ISC](https://img.shields.io/badge/License-ISC-teal.svg)](https://opensource.org/licenses/ISC)
[![React 19](https://img.shields.io/badge/React-19.0-blue.svg)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-20.x-green.svg)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-336791.svg)](https://www.postgresql.org/)
[![AWS S3 Presigned](https://img.shields.io/badge/AWS-S3_Presigned_I/O-FF9900.svg)](https://aws.amazon.com/s3/)

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph ClientTier ["1. Client Tier (React 19 + Tailwind CSS + Zustand)"]
        UI[Modern Keyboard-First UI]
        Theme[Dark / Light Mode Engine]
        CmdK[Command Palette & Shortcuts]
        Kanban[Drag & Drop Kanban Board]
        Sprints[Sprint Backlog & Burndown]
        Analytics[DORA Flow & Sprint Telemetry]
        Presence[Live Collaborator Presence]
        S3DirectUpload[Direct Browser-to-S3 Binary Upload]
    end

    subgraph APITier ["2. API & Real-Time Tier (Node.js Express + Socket.io)"]
        Auth[JWT Auth & RBAC Guard]
        TaskCtrl[Task & Subtask Manager]
        DepCtrl[Cycle-Safe DAG Dependencies Engine]
        SprintCtrl[Scrum Sprint Lifecycle]
        RiskEngine[Predictive Sprint Rollover & DORA Analyzer]
        GitWebhook[Git Webhook & Commit Trigger Parser]
        PresignCtrl[AWS S3 Presigned URL Generator]
        SocketServer[Socket.io Real-Time Hub]
    end

    subgraph CloudAndStorage ["3. Polyglot Storage & Cloud Infrastructure"]
        S3Bucket[(Amazon S3 / R2 Bucket - Task Attachments)]
        RDS[(Amazon RDS PostgreSQL - ACID Relational Graph)]
        Mongo[(MongoDB - Event Sourcing & Audit Logs)]
        Redis[(Redis Pub/Sub - Distributed WebSocket Clustering)]
    end

    UI -->|1. Request Presigned URL| PresignCtrl
    PresignCtrl -->|2. Return Time-Limited PUT URL| UI
    UI -->|3. PUT Binary Stream Directly| S3Bucket
    UI -->|4. Record Metadata| TaskCtrl

    UI --> Auth
    UI --> SocketServer
    SocketServer <--> Redis
    TaskCtrl --> RDS
    DepCtrl --> RDS
    SprintCtrl --> RDS
    RiskEngine --> RDS
    GitWebhook --> RDS
    TaskCtrl --> Mongo
    SocketServer --> UI
```

---

## 🏗️ Core Engineering Highlights & Design Principles

### 1. ☁️ High-Throughput I/O: Direct-to-S3 Cloud Offloading
* **The Architecture:** Traditional monoliths route multi-megabyte media uploads through the main web server, blocking worker threads and consuming excessive RAM. Flux utilizes the **AWS SDK v3 S3 Presigned URL pattern**:
  1. The browser requests an ephemeral cryptographic upload signature from the API (`POST /attachments/presigned-url`).
  2. The browser streams the binary payload directly to Amazon S3 (or S3-compatible endpoints like Cloudflare R2 / LocalStack).
  3. Once confirmed, file metadata is recorded in PostgreSQL.
* **Impact:** Eliminates Node.js event-loop I/O bottlenecks and enables zero-cost cloud asset hosting.

### 2. 🗄️ Polyglot Persistence: Specialized Storage for Distinct Workloads
* **PostgreSQL 17 (ACID Relational Core):** Guarantees strict transactional integrity, referential constraints, and foreign key cascades for users, organizations, sprint lifecycles, and relational task graphs.
* **MongoDB 7 (Append-Only Event Sourcing):** Ingests real-time collaborator activity streams and audit histories with high write throughput and schema-agnostic metadata flexibility.
* **Redis 7 (Distributed Pub/Sub Broker):** Enables horizontal WebSocket scalability and real-time room broadcasting across multiple stateless backend instances.

### 3. 🛡️ Algorithmic Integrity: Cycle-Safe Directed Acyclic Graphs (DAG)
* **Deadlock Prevention:** Circular dependencies in project management (e.g. *Task A blocks Task B blocks Task A*) lead to critical workflow deadlocks.
* **Graph Traversal:** Before establishing any blocking link, Flux performs a **Depth-First Search (DFS)** traversal across the task dependency graph. If a back-edge creating a cycle is detected, the operation is rejected before database commit.

### 4. 🔮 Predictive Delivery Telemetry & DORA Flow Analytics
* **Sprint Rollover Risk Analyzer:** Rather than static retrospective charts, Flux dynamically projects end-of-sprint completion probability by comparing required daily velocity against historical team burn rate.
* **DORA Metrics Suite:** Real-time visibility into **Lead Time** (Creation ➔ Done), **Cycle Time** (In Progress ➔ Done), **Flow Efficiency (%)**, and **Weekly Throughput**.
* **Bottleneck Discovery:** Identifies congested pipeline stages and Work-In-Progress (WIP) limit violations in real time.

### 5. 🔗 Git-Native Workflow Automation
* **Smart Commit Parsing:** Seamlessly links commits and transitions task states directly from developer commit messages (e.g., `git commit -m "[FLX-101] Optimize database indexing status:done"`).
* **Webhook Receiver:** Webhook ingestion endpoint (`POST /api/webhooks/git`) compatible with GitHub and GitLab push events.

---

## 💎 Key Feature Matrix

| Domain | Capabilities Implemented in Flux |
| :--- | :--- |
| **Agile & Scrum** | Single-Active Sprint Integrity, Day-by-Day Burndown Guideline, Interactive Subtasks, WIP Limit Guards |
| **Collaboration** | Live Collaborator Presence Heartbeat, Rich `@Mention` Comments, Unread Notifications Badge |
| **Developer UX** | Command Palette (`Cmd+K`), Keyboard Shortcuts (`?`), Optimistic UI Transitions, First-Class Dark Mode |
| **DevOps & Cloud** | Multi-container Docker Compose, Amazon RDS & S3 Terraform scripts, ALB Health & Telemetry Metrics API |

---

## 🐳 Quickstart with Docker Compose

Run the complete distributed multi-container environment locally:

```bash
docker-compose up --build
```

Services initialized:
* **Web Client (SPA):** `http://localhost:3000`
* **API Service:** `http://localhost:5000`
* **Health & Metrics:** `http://localhost:5000/api/health`
* **PostgreSQL:** `localhost:5432`
* **MongoDB:** `localhost:27017`
* **Redis:** `localhost:6379`

---

## ☁️ AWS Infrastructure as Code (Terraform)

Deploy production-grade AWS infrastructure (S3, RDS PostgreSQL, ECS Cluster) using Terraform:

```bash
cd infra/terraform
terraform init
terraform plan
terraform apply
```

---

## 🛠️ Local Development Setup

### 1. Backend Server
```bash
cd server
npm install
npm run migrate    # Runs PostgreSQL schema migrations
npm run seed       # Seeds initial demo projects and tasks
npm run dev        # Starts server on port 5000
```

### 2. Frontend Client
```bash
cd client
npm install
npm run dev        # Starts Vite dev server on port 5173
```
