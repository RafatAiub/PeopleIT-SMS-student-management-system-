# PeopleNIT flows

These diagrams show how the system works and how we change it. GitHub draws them automatically. In VS Code, open the preview with `Ctrl+Shift+V`; you may need the "Markdown Preview Mermaid Support" extension.

Live whiteboard version: https://claude.ai/artifact/N7gkZDsXYn8cBDydbmXZfR

---

## 1. Which skill do I use?

```mermaid
flowchart TD
    A([I want something]) --> B{What kind?}
    B -->|Question: where are we, what's next| S["/status"]
    B -->|Text, colour, layout, one field, small bug| C["/change page — what"]
    B -->|New feature, or touches money, database or permissions| F["/feature idea"]
    C --> C2{Needs a database, permission or money change?}
    C2 -->|No| C3[Edit → type check → changelog → commit]
    C2 -->|Yes| F
    F --> F2[Plan + time estimate shown to you]
    F2 --> F3[Build in a separate copy]
    F3 --> V["/verify branch"]
    V --> D([Try it at localhost:5173])
    C3 --> D
    D --> P{Happy?}
    P -->|Yes| PUSH[You say 'push']
    P -->|No| C
```

## 2. Building a feature (`/feature`)

```mermaid
flowchart LR
    subgraph Plan
      P1[Read STATUS + CODEMAP] --> P2[Copy the nearest feature's shape] --> P3[5–10 line plan + defaults]
    end
    subgraph Build
      B1[Database model + one migration] --> B2[Server module: routes, service, logic]
      B2 --> B3[Settings on/off switch + permission]
      B3 --> B4[Page + sidebar + Bangla text]
      B4 --> B5[Tests: isolation, permission, money-once]
    end
    subgraph Finish
      F1["/verify"] --> F2[Docs: feature doc, STATUS, CHANGELOG] --> F3[Tell owner how to try it]
    end
    Plan --> Build --> Finish
```

## 3. Merge and check (`/verify`)

```mermaid
flowchart TD
    M[Merge branch into Habib] --> R[Rebuild database from empty]
    R --> DR{Drift check = 0?}
    DR -->|No| FIX[Fix migration] --> R
    DR -->|Yes| ST[Stop backend]
    ST --> PV{Preview update drops data?}
    PV -->|Yes| ASK[Ask owner first]
    PV -->|No| PU[Push schema to preview + generate]
    PU --> TS[Type check both + build]
    TS --> TE[Run only the related tests]
    TE --> RS[Restart backend, health = 200]
    RS --> CL[Remove worktree, update docs, commit]
```

## 4. Every request through the server

```mermaid
flowchart LR
    U[Browser] --> API["/api/v1/..."]
    API --> A1{Logged in?}
    A1 -->|No| E401[401]
    A1 -->|Yes| A2[Which school? institutionId]
    A2 --> A3{School paid?}
    A3 -->|Disabled| E402[402 SUBSCRIPTION_INACTIVE]
    A3 -->|Restricted + write| E402
    A3 -->|Active / read| A4{Role allowed?}
    A4 -->|No| E403[403 PERMISSION_DENIED]
    A4 -->|Yes| A5{Module on?}
    A5 -->|No| E403M[403 MODULE_DISABLED]
    A5 -->|Yes| SV[Service → Prisma → PostgreSQL]
```

## 5. Money flow A: schools pay PeopleNIT

```mermaid
sequenceDiagram
    participant J as Scheduler
    participant S as School
    participant P as PeopleNIT super-admin
    J->>S: 1st: invoice (flat or per student)
    loop Days 1–10
      J->>S: SMS + email reminder
      P->>S: Phone call (call log)
    end
    alt Pays online (bKash / SSLCommerz)
      S->>P: Gateway confirms → auto credit
    else Pays manually (bKash / Nagad TrxID)
      S->>P: Submits TrxID
      P->>P: Checks statement → Approve / Reject
    end
    P-->>S: Receipt + access unlocked
    Note over J,S: Unpaid after the 10th → Restricted (read-only) → Disabled
```

## 6. Money flow B: students pay their school

```mermaid
flowchart LR
    F1[Set fee per student: monthly or yearly] --> F2[Monthly invoices made]
    F2 --> F3{Paid?}
    F3 -->|Counter / online| F4[Receipt in school's design + SMS]
    F3 -->|Not yet| F5[Dues report + reminders]
    F5 --> F6{Still unpaid?}
    F6 -->|Yes, rule on| F7[Student restricted: FEE_RESTRICTED]
    F6 -->|Paid| F4
```

## 7. System layers

```mermaid
flowchart TB
    subgraph People
      SA[Super-admin] & AD[School admin] & TE[Teacher] & ST[Student] & GU[Guardian] & VI[Visitor]
    end
    subgraph Frontend["Frontend — React + Vite"]
      C1[Super-admin console] & C2[School dashboard] & C3[Portal] & C4[School website]
    end
    subgraph Backend["Backend — Express + TS"]
      MW[Checks: auth, tenant, access, permission, module] --> MOD[65 feature modules]
    end
    subgraph Data
      PG[(PostgreSQL + Prisma)] & RD[[Redis + BullMQ jobs]] & PDF[PDF + Bangla font]
    end
    subgraph Outside
      SMS[SMS gateway] & EM[Brevo email] & WP[Web push: FCM / Mozilla / Windows / Apple] & PAY[bKash / Nagad / SSLCommerz]
    end
    People --> Frontend --> Backend
    MOD --> Data
    RD --> SMS & EM & WP
    MOD --> PAY
```
