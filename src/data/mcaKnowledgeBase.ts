import {DocCategory} from '../types/rag';

export interface SeedDocument {
  doc_id: string;
  title: string;
  category: DocCategory;
  source_file: string;
  updated_at: string;
  content: string;
}

export const MCA_CATEGORIES: DocCategory[] = [
  'Syllabus',
  'Timetable',
  'Notices',
  'Attendance',
  'Placements',
];

export interface StarterPrompt {
  category: DocCategory;
  label: string;
  question: string;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    category: 'Syllabus',
    label: 'Semester II Core & Credits',
    question: 'What are the core subjects, course codes, and credit distribution in MCA Semester II?',
  },
  {
    category: 'Timetable',
    label: 'Wednesday Lab & Classes',
    question: 'Show the Wednesday class and lab schedule for MCA Semester I and Semester III.',
  },
  {
    category: 'Notices',
    label: 'Exam Form & Mini-Project Deadlines',
    question: 'What are the submission deadlines for end-semester exam forms and the Semester III mini-project viva?',
  },
  {
    category: 'Attendance',
    label: 'Condonation & Detention Rules',
    question: 'What is the minimum attendance rule, medical condonation limit, and detention threshold?',
  },
  {
    category: 'Placements',
    label: 'CGPA, Backlogs & Dream Offers',
    question: 'What are the CGPA and backlog eligibility rules for placements, and how does the Dream offer upgrade work?',
  },
];

export const SEED_DOCUMENTS: SeedDocument[] = [
  {
    doc_id: '01_mca_syllabus',
    title: 'MCA Master of Computer Applications — Official Syllabus (2025–2027)',
    category: 'Syllabus',
    source_file: '01_mca_syllabus.md',
    updated_at: '2026-11-15T09:00:00Z',
    content: `# MCA Master of Computer Applications — Official Syllabus (2025–2027)

## Program Overview
The Master of Computer Applications (MCA) is a two-year (4-semester) full-time postgraduate program totaling 84 credits. Each semester balances core computer science theory, programming laboratories, elective tracks, and industry-oriented project work.

## Semester I — Foundations & Systems (22 Credits)
- **MCA101: Mathematical Foundations for Computer Science** (4 Credits) — Discrete mathematics, graph theory, probability distributions, linear algebra for computing, and combinatorics.
- **MCA102: Advanced Data Structures & Algorithms** (4 Credits) — Asymptotic analysis, balanced search trees (AVL, Red-Black, B-Trees), heaps, dynamic programming, greedy strategies, and NP-completeness.
- **MCA103: Relational & NoSQL Database Systems** (4 Credits) — ER modeling, normalization (up to BCNF/4NF), SQL query optimization, ACID transactions, concurrency control, and document/vector databases.
- **MCA104: Operating Systems & Linux Internals** (3 Credits) — Process scheduling, threads, deadlocks, virtual memory, file systems, and shell scripting.
- **MCA105: Python & Object-Oriented Programming Lab** (3 Credits) — Modular Python, OOP design patterns, unit testing, and REST API scripting.
- **MCA106: Data Structures & Database Lab** (4 Credits) — Practical implementation of graph algorithms, indexing, and SQL stored procedures.

## Semester II — Networks, Web & AI Core (22 Credits)
- **MCA201: Computer Networks & Network Security** (4 Credits) — TCP/IP suite, routing protocols (OSPF, BGP), TLS/SSL cryptography, firewalls, and intrusion detection.
- **MCA202: Full-Stack Web Engineering** (4 Credits) — TypeScript, React component architecture, FastAPI/Node REST services, authentication, and container deployment.
- **MCA203: Artificial Intelligence & Machine Learning** (4 Credits) — Search algorithms, supervised and unsupervised learning, neural networks, evaluation metrics, and transformer fundamentals.
- **MCA204: Software Engineering & Agile Architecture** (3 Credits) — SDLC, domain-driven design, CI/CD pipelines, automated testing, and microservices patterns.
- **MCA205: Web Engineering & API Lab** (3 Credits) — End-to-end web application with database persistence and API documentation.
- **MCA206: AI & Machine Learning Lab** (4 Credits) — Scikit-learn, PyTorch fundamentals, model evaluation, and feature engineering.

## Semester III — Cloud, Big Data & Electives (22 Credits)
- **MCA301: Cloud Computing & DevOps** (4 Credits) — Virtualization, Docker containers, Kubernetes orchestration, Infrastructure as Code, and serverless workflows.
- **MCA302: Big Data Analytics & Distributed Systems** (4 Credits) — MapReduce, Apache Spark, stream processing, CAP theorem, and distributed consensus.
- **MCA303: Elective I — Generative AI & LLM Systems** (4 Credits) — Prompt engineering, Retrieval-Augmented Generation (RAG), vector embeddings (ChromaDB/FAISS), local model serving with Ollama/Gemma, and agentic workflows.
- **MCA304: Elective II — Cybersecurity & Cloud Forensics** (4 Credits) — Vulnerability assessment, OWASP Top 10, identity governance, and incident response.
- **MCA305: Mini Project & Technical Seminar** (6 Credits) — Team-based software system evaluated by an internal panel and external industry mentor.

## Semester IV — Capstone & Industry Internship (18 Credits)
- **MCA401: Major Capstone Project / Industry Internship** (14 Credits) — Full-semester (16–20 weeks) industry internship or faculty-mentored research project culminating in a thesis and live demonstration.
- **MCA402: Comprehensive Viva Voce** (4 Credits) — Holistic assessment across core computer science, system design, and project architecture.

## Grading & Passing Criteria
- Minimum passing grade per theory and laboratory course is **40% overall** (minimum 35% in End-Semester Examination and 40% in Continuous Internal Evaluation).
- Grade points follow a 10-point scale: O (10), A+ (9), A (8), B+ (7), B (6), C (5), P (4), F (0).`,
  },
  {
    doc_id: '02_mca_timetable',
    title: 'MCA Department Class & Laboratory Timetable (Odd Semester 2026–27)',
    category: 'Timetable',
    source_file: '02_mca_timetable.md',
    updated_at: '2026-11-16T09:00:00Z',
    content: `# MCA Department Class & Laboratory Timetable (Odd Semester 2026–27)

## Academic Slot Timings
- **Slot 1**: 09:00 AM – 10:00 AM
- **Slot 2**: 10:00 AM – 11:00 AM
- **Short Break**: 11:00 AM – 11:15 AM
- **Slot 3**: 11:15 AM – 12:15 PM
- **Slot 4**: 12:15 PM – 01:15 PM
- **Lunch Break**: 01:15 PM – 02:00 PM
- **Afternoon Lab / Elective Block**: 02:00 PM – 04:00 PM
- **Faculty Mentoring / Remediation**: 04:00 PM – 04:45 PM

## MCA Semester I Weekly Schedule (Lecture Hall: LH-201)
- **Monday**:
  - 09:00–10:00: MCA101 Math Foundations (Dr. R. Kulkarni) — LH-201
  - 10:00–11:00: MCA102 Data Structures & Algorithms (Prof. S. Menon) — LH-201
  - 11:15–12:15: MCA103 Database Systems (Dr. P. Verma) — LH-201
  - 12:15–01:15: MCA104 Operating Systems (Prof. A. Nair) — LH-201
  - 02:00–04:00: MCA105 Python & OOP Lab (Batch A: CL-1 | Batch B: CL-2)
- **Tuesday**:
  - 09:00–10:00: MCA102 Data Structures & Algorithms — LH-201
  - 10:00–11:00: MCA104 Operating Systems — LH-201
  - 11:15–12:15: MCA101 Math Foundations — LH-201
  - 12:15–01:15: Technical Communication Workshop — LH-201
  - 02:00–04:00: MCA106 DS & Database Lab (Batch A: CL-2 | Batch B: CL-1)
- **Wednesday**:
  - 09:00–10:00: MCA103 Database Systems — LH-201
  - 10:00–11:00: MCA101 Math Foundations — LH-201
  - 11:15–12:15: MCA102 Data Structures & Algorithms — LH-201
  - 02:00–04:00: MCA105 Python & OOP Lab (Batch B: CL-1 | Batch A: CL-2)
- **Thursday**:
  - 09:00–10:00: MCA104 Operating Systems — LH-201
  - 10:00–11:00: MCA103 Database Systems — LH-201
  - 11:15–12:15: MCA101 Math Foundations (Tutorial) — LH-201
  - 02:00–04:00: MCA106 DS & Database Lab (Batch B: CL-2 | Batch A: CL-1)
- **Friday**:
  - 09:00–11:00: Competitive Coding & Problem Solving Seminar — Seminar Hall B
  - 11:15–12:15: MCA102 Data Structures (Quiz / Review) — LH-201
  - 02:00–04:00: Open Lab & Faculty Mentoring — CL-1 & Faculty Cabins

## MCA Semester III Weekly Schedule (Lecture Hall: LH-304)
- **Monday**:
  - 09:00–10:00: MCA301 Cloud Computing & DevOps (Dr. K. Deshmukh) — LH-304
  - 10:00–11:00: MCA302 Big Data Analytics (Prof. M. Iyer) — LH-304
  - 11:15–12:15: MCA303 Elective I: GenAI & LLM Systems (Dr. N. Rao) — LH-304
  - 02:00–04:00: Cloud & Containerization Lab — Cloud Lab CL-3
- **Tuesday**:
  - 09:00–10:00: MCA303 Elective I: GenAI & LLM Systems — LH-304
  - 10:00–11:00: MCA304 Elective II: Cybersecurity — LH-305
  - 11:15–12:15: MCA301 Cloud Computing & DevOps — LH-304
  - 02:00–04:00: GenAI & RAG Systems Studio Lab (Ollama & Vector DBs) — AI Lab CL-4
- **Wednesday**:
  - 09:00–10:00: MCA302 Big Data Analytics — LH-304
  - 10:00–11:00: MCA301 Cloud Computing & DevOps — LH-304
  - 11:15–12:15: Placement Aptitude & System Design Prep — Auditorium A
  - 02:00–04:00: Cloud & DevOps Lab — Cloud Lab CL-3
- **Thursday**:
  - 09:00–10:00: MCA303 Elective I: GenAI & LLM Systems — LH-304
  - 10:00–11:00: MCA302 Big Data Analytics — LH-304
  - 11:15–12:15: MCA304 Elective II: Cybersecurity — LH-305
  - 02:00–04:00: MCA305 Mini Project Sprint Review — Innovation Lab
- **Friday**:
  - 09:00–11:00: Industry Guest Lecture / Alumni Tech Talk — Seminar Hall A
  - 11:15–01:15: MCA305 Mini Project Mentoring — Faculty Cabins
  - 02:00–04:00: Open AI & Distributed Systems Lab — CL-4`,
  },
  {
    doc_id: '03_department_notices',
    title: 'Department of Computer Applications — Official Notices & Circulars',
    category: 'Notices',
    source_file: '03_department_notices.md',
    updated_at: '2026-11-26T10:30:00Z',
    content: `# Department of Computer Applications — Official Notices & Circulars

## Notice 01: End-Semester Examination Form Submission (Circular No. MCA/EXAM/2026-14)
- **Issue Date**: November 18, 2026
- **Regular Submission Deadline**: December 10, 2026 (up to 05:00 PM via Student ERP Portal)
- **Late Fee Window**: December 11 – December 15, 2026 with a late fee of INR 500 per paper.
- **Requirement**: Students must clear library dues and maintain at least 75% attendance (or approved condonation) before admit cards are generated on December 18, 2026.

## Notice 02: MCA Semester III Mini-Project Final Evaluation & Viva (Circular No. MCA/PROJ/2026-09)
- **Issue Date**: November 22, 2026
- **Evaluation Dates**: December 8 – December 9, 2026 (09:30 AM onwards in AI Lab CL-4 and Innovation Lab).
- **Deliverables Required**:
  1. Hardbound or spiral-bound project report signed by the internal guide (2 copies).
  2. Live working demonstration of the deployed or local software system (no slide-only demos).
  3. Git repository link and architecture diagram submitted on the department LMS by December 6, 2026.

## Notice 03: Winter Campus Hackathon — "Build Local AI" (Circular No. MCA/TECH/2026-21)
- **Issue Date**: November 25, 2026
- **Event Date**: December 12 – December 13, 2026 (24-Hour On-Campus Hackathon at Main Auditorium).
- **Eligibility**: Open to all MCA Semester I and Semester III students in teams of 2 to 4 members.
- **Themes**: Offline RAG Assistants, Campus Automation, Privacy-First Healthcare Tools, and FinTech Risk Modeling.
- **Registration**: Free registration via the Coding Club portal before December 5, 2026. Winners receive INR 25,000 prize pool and direct fast-track interviews for summer internships.

## Notice 04: Central Library Winter Book Renewal & No-Dues Clearance
- **Issue Date**: November 20, 2026
- All borrowed reference textbooks must be returned or renewed on or before December 14, 2026.
- Unreturned books beyond the due date incur INR 5/day fine and will hold semester exam hall tickets.
- Digital access to IEEE Xplore, ACM Digital Library, and SpringerLink remains active 24/7 via institutional SSO.

## Notice 05: Post-Matric & Merit-cum-Means Scholarship Verification
- **Issue Date**: November 26, 2026
- Students applying for state or central merit scholarships must submit original income certificates, Aadhaar-linked bank passbook copies, and previous semester mark sheets to the Administrative Block (Counter 3) by December 7, 2026.`,
  },
  {
    doc_id: '04_attendance_policy',
    title: 'MCA Attendance & Examination Eligibility Policy (Academic Regulations 2026)',
    category: 'Attendance',
    source_file: '04_attendance_policy.md',
    updated_at: '2026-11-10T09:00:00Z',
    content: `# MCA Attendance & Examination Eligibility Policy (Academic Regulations 2026)

## 1. Mandatory Minimum Attendance Requirement
- Every MCA student is required to maintain a **minimum of 75% attendance** in **each individual theory and laboratory course** as well as 75% overall aggregate attendance in a semester.
- Attendance is recorded per lecture/lab session via faculty ERP roll call and biometric lab check-in within the first 10 minutes of class.

## 2. Condonation for Medical & Official Duty (65% to 74%)
- Students whose attendance falls between **65% and 74.9%** may apply for attendance condonation up to a maximum of **10%** solely under two valid grounds:
  1. **Medical Emergency / Hospitalization**: Requires a registered medical practitioner's certificate, hospital discharge summary, and diagnostic reports submitted within **5 working days** of resuming classes.
  2. **Official Institutional Representation**: Participating in university-approved hackathons, technical symposiums, national sports, or T&P cell placement drives with prior written authorization from the Head of Department (HOD).
- Condonation is subject to verification by the Class Advisor, HOD, and final approval by the Dean of Academics. Condonation can be availed at most **twice** during the entire 2-year MCA program.

## 3. Detention & Debarment Rule (Below 65%)
- Students recording **strictly below 65% attendance** in any course (even after accounting for approved official duty) are **detained** from appearing in the End-Semester Examination for that specific course.
- Detained students receive an "NA / Detained" grade and must re-register and attend classes for that course in the next regular offering semester.

## 4. Laboratory & Continuous Assessment Attendance
- Laboratory courses (MCA105, MCA106, MCA205, MCA206, CL-3/CL-4 labs) require completing at least **80% of scheduled lab experiments** and submitting lab records on time to qualify for the external practical viva.
- Missing a scheduled internal assessment test without prior medical/official approval results in zero marks for that component; a single re-test is permitted only for documented emergencies.

## 5. Attendance Monitoring & Dispute Window
- Attendance percentages are published every Friday on the Student ERP dashboard.
- Any discrepancy (e.g., missed biometric punch or authorized OD not marked) must be reported to the respective course faculty within **7 calendar days**. End-of-semester bulk corrections are not permitted.`,
  },
  {
    doc_id: '05_placement_guidelines',
    title: 'Training & Placement (T&P) Cell — MCA Placement & Internship Guidelines',
    category: 'Placements',
    source_file: '05_placement_guidelines.md',
    updated_at: '2026-11-12T09:00:00Z',
    content: `# Training & Placement (T&P) Cell — MCA Placement & Internship Guidelines

## 1. Registration & Core Eligibility Criteria
- Final-year MCA students (Semester III & IV) must register on the T&P Portal by August 15 with a verified academic resume and semester mark sheets.
- **Standard Eligibility**: Minimum **6.50 CGPA** (equivalent to 65% aggregate across undergraduate and MCA semesters completed so far) and **zero active backlogs** at the time of company registration.
- Students with **1 active backlog** are permitted to sit only for select companies that explicitly waive backlog restrictions, provided they clear the backlog before joining. Students with **2 or more active backlogs** are suspended from placement drives until cleared.

## 2. Offer Tiers & "One Student, One Core Offer" Policy
- Campus recruiters are classified into three compensation tiers:
  - **Standard Tier**: CTC up to INR 7.0 LPA
  - **Dream Tier**: CTC between INR 7.01 LPA and INR 12.0 LPA
  - **Super-Dream Tier**: CTC above INR 12.0 LPA
- **Upgrade Rule**:
  - A student selected in a **Standard Tier** company may sit for **Dream** or **Super-Dream** drives, provided the new CTC is at least **1.5x** their existing offer.
  - A student selected in a **Dream Tier** company is eligible to upgrade once to a **Super-Dream Tier** company.
  - Once a student secures a **Super-Dream** offer (or accepts 2 total offers), they are marked **Placed** and exited from further campus drives.

## 3. Summer & Semester-IV Industry Internships (PPO Policy)
- All MCA Semester IV students must complete a 16–20 week full-time internship (MCA401).
- If an internship converts into a **Pre-Placement Offer (PPO)**:
  - A PPO in the **Dream or Super-Dream tier** counts as the student's final campus offer.
  - A PPO in the **Standard tier** allows one additional upgrade attempt in Dream/Super-Dream drives.
- Students bringing **off-campus internship offers** must submit the official offer letter on company letterhead to the T&P Coordinator at least 10 days before joining for academic credit approval.

## 4. Drive Discipline & Mandatory Attendance
- Attendance is **mandatory** for Pre-Placement Talks (PPTs) and technical assessments once a student opts in for a company drive.
- **Three-Strike Rule**:
  - Opting into a drive and failing to appear for the test or interview without 24-hour prior valid notice counts as 1 strike.
  - Rejecting an offer after final selection counts as 2 strikes.
  - Accumulating **3 strikes** results in immediate debarment from the T&P Cell for the remainder of the academic year.
- Formal business attire and college ID card are compulsory for all on-campus interviews and GD rounds.`,
  },
];
