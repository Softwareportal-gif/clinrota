# Praxxt live demo: run sheet

About 25 minutes. You play every role yourself on www.praxxt.com, in this order:
school administrator, clinical coordinator, student, clinical supervisor, ward in-charge.

---

## A. The day before

1. **Email must work.** In Resend, Domains, praxxt.com must say **Verified**. Students and supervisors sign in from emailed links, so the demo can't run without it.
2. **One inbox for every role.** Use Gmail "+" addresses. They all arrive in your own inbox:

   | Role | Email to use |
   |---|---|
   | School administrator | yourname+admin@gmail.com |
   | Clinical coordinator | yourname+coordinator@gmail.com |
   | Clinical supervisor | yourname+supervisor@gmail.com |
   | Student | yourname+student@gmail.com |
   | Ward in-charge (no account) | yourname+incharge@gmail.com |

3. **Authenticator app on your phone.** Install Google Authenticator or Microsoft Authenticator. Every account except clinical supervisors (including yours as super admin) is asked to scan a QR code at its first sign-in, then for a 6-digit code at each sign-in. One app holds all your demo accounts. **Save each account's backup codes** when they're shown.
4. **One browser window per role**, so you never sign out on stage. Make 4 Chrome profiles (click your profile picture in Chrome, then Add): Admin, Coordinator, Student, Supervisor.
5. **Files on your desktop:**
   - `students.csv`: download the template on the Import students page and put one row with the +student address, level `Level 300`.
   - Your school's assessment form as a PDF (for the evaluation-criteria upload).
6. **Create the school (2 minutes, before the audience arrives).** Sign in at www.praxxt.com/admin/login as the super admin, then Schools, then New school. Enter the school name, the town, the administrator's name and the **+admin** email, plus a temporary password. Click **Add school and invite administrator**.
7. **Rehearse once**, start to finish, the day before.

---

## B. On stage

### 1. School administrator: set up the programme (3 min)
Admin window. Sign in at www.praxxt.com/login with the +admin email and temporary password.

1. Click **New programme**. Name `Nursing`, level `BSc`, criteria **Lasater (Nursing/Midwifery)**. Click **Create programme**.
2. Under the programme, click **Add clinical coordinator**. Enter a name and the **+coordinator** email (a temporary password is optional). Click **Add coordinator**.

*Say:* "The school sets up each programme once and hands it to its clinical coordinator."

*Say at the first code screen:* "Staff and students sign in with a password and a code from their phone, so records stay protected even if a password leaks. Busy ward supervisors skip this step."

### 2. Coordinator: get the programme ready (6 min)
Coordinator window. Open the invitation email and sign in.
The dashboard shows a **Get started** checklist. Follow it top to bottom:

1. **Add site.** Name `Ridge Hospital`, location, max capacity `10`. Click **Create site**. On the site page, add wards: `Medical Ward, Surgical Ward`.
2. **Add supervisor.** On the same site page, under **Clinical supervisors**, enter a name and the **+supervisor** email, then click **Invite**.
3. **Year levels.** Cohorts: name `Level 300`, academic year, term, **start and end dates** (all required). Click **Add cohorts**.
4. **Import students.** Choose `students.csv`, then **Confirm import**. Go to Students, tick the student and **Send invitations**.
5. **Evaluation criteria** (left menu). Under **Use your own criteria**, upload the PDF and click **Read criteria** (10 to 30 seconds). Check the preview, then click **Use these criteria**.
   *Say:* "Every school grades differently. Upload your own form and Praxxt grades on it from then on."
6. **Open period.** Level `Level 300`, rank 1 to 3 hospitals. **Placement starts: today's date** (a later date means the student can't log a case yet). Set a placement end date and a deadline, tick **Email and notify the students**, then click **Open placement period**.

### 3. Student: choose a hospital (2 min)
Student window. Open the invitation email and sign in.

1. On the dashboard, under **Choose your placement**, click **Add** next to Ridge Hospital.
2. Click **Submit choices**.

*Say:* "No paper forms. Students rank hospitals on their phone."

### 4. Coordinator: place the students (2 min)
Coordinator window, **Placement periods**:

1. Click **Close choices now**, then **Propose placements**.
2. Check the hospital (the supervisor is filled in), then click **Post all**.
3. Show the **placement letter** PDF that was just made.

*Say:* "A whole class placed in minutes, with letters for the hospital and the supervisor."

### 5. Student: log a case (3 min)
Student window. Refresh: **My placements** shows Ridge Hospital.

1. Click **Log a case**. Choose the ward and a case type, type a title, pick a supervision level, then click **Start entry**.
2. Fill the 4 short steps (Subjective, Objective, Assessment, Plan). Click **Submit for review**.

*Say:* "The logbook is digital and structured, with no patient identifiers."

### 6. Supervisor: approve and grade (4 min)
Supervisor window. Open the invitation email and sign in.

1. Under **Pending review**, open the case. Tick **I attest...**, then click **Approve**.
2. Under **Competency evaluations**, open the student. The items are **the criteria the coordinator uploaded**. Rate each one, then click **Mark as final**.

*Say:* "The supervisor grades on the school's own criteria, and the score is calculated instantly."

### 7. Ward in-charge evaluation, no account needed (3 min, optional)
1. Student window: **Unit evaluations**, request one from the in-charge at the **+incharge** email.
2. Open that email, fill in the form (professional licence number, ratings) and submit. Progress saves as you go and the link never expires.
3. Coordinator window: **Unit evaluations** shows it.

### 8. Coordinator: the full picture (2 min)
Dashboard: rotations with scores. Click the student for their full record and PDF. Show Compliance and the eligibility checklist.

*Close:* "From placement to grade to eligibility, in one place, for every health programme."

---

## C. If something goes wrong

- **No invitation email:** check spam. On the login page, use **Email a sign-in link**.
- **Lost the phone with the authenticator app:** use a backup code ("Lost your phone? Use a backup code"). Or reset it: the super admin console, the school admin home page and the coordinator's Students page all have **Someone lost their phone?**
- **Coordinator or admin locked out:** sign in with the temporary password you set when adding them.
- **Student can't log a case:** the placement start date is in the future. Coordinator: open the rotation and change the start date to today.
- **Category list empty when logging:** the coordinator adds case types under **Competencies**.
