
# Database Models

This document provides an overview of the database models used in the Student Tracking System. These models are defined using Sequelize, a promise-based Node.js ORM for Postgres, MySQL, MariaDB, SQLite and Microsoft SQL Server.

## Models

### ActivityTracker

*   **Purpose:** Tracks activities performed by users in the system.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the activity.
    *   `performedBy`: (INTEGER) - The ID of the user who performed the activity. References the `Users` model.
    *   `activityType`: (STRING) - The type of activity performed (e.g., 'role_added', 'user_deleted').
    *   `details`: (JSON) - Additional details about the activity.
*   **Timestamps:** `createdAt` is enabled, `updatedAt` is disabled.

### Counter

*   **Purpose:** Represents a counter in a department.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the counter.
    *   `CounterName`: (STRING) - The name of the counter.
    *   `DepartmentName`: (STRING) - The name of the department the counter belongs to. References the `departments` model.
*   **Indexes:**
    *   A unique index on `CounterName` and `DepartmentName`.

### Department

*   **Purpose:** Represents a department within a location.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the department.
    *   `departmentName`: (STRING) - The name of the department.
    *   `locationName`: (STRING) - The name of the location the department belongs to.
    *   `hodName`: (STRING) - The name of the Head of Department.
    *   `hodEmail`: (STRING) - The email of the Head of Department.
*   **Associations:**
    *   Belongs to `Location` via `locationName`.

### EmailLog

*   **Purpose:** Logs emails sent from the system.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the email log.
    *   `nightoutLogId`: (INTEGER) - The ID of the related nightout log.
    *   `cvue`: (STRING) - The CVUE of the student.
    *   `studentName`: (STRING) - The name of the student.
    *   `toEmail`: (STRING) - The recipient's email address.
    *   `ccEmail`: (STRING) - The CC recipient's email address.
    *   `subject`: (STRING) - The subject of the email.
    *   `body`: (TEXT) - The body of the email.
    *   `success`: (TINYINT) - Whether the email was sent successfully.
    *   `errorMessage`: (TEXT) - Any error message if the email failed to send.
    *   `sentAt`: (STRING) - The timestamp when the email was sent.
    *   `sentForDate`: (DATEONLY) - The date for which the email was sent.
*   **Table Name:** `email_logs`
*   **Timestamps:** Disabled.

### EmployeeStudentMaster

*   **Purpose:** A master record for both employees and students.
*   **Schema:**
    *   `EmployeeId`: (TEXT) - The ID of the employee.
    *   `StudentNo`: (TEXT) - The student number.
    *   `EmployeeName`: (TEXT) - The name of the employee/student.
    *   `EmployeeCode`: (TEXT) - The employee code.
    *   `Batch`: (TEXT) - The batch of the student.
    *   `Gender`: (TEXT) - The gender of the person.
    *   `Designation`: (TEXT) - The designation of the employee.
    *   `Status`: (TEXT) - The status of the person.
    *   `CompanyFName`: (TEXT) - The company's first name.
    *   `DOB`: (TEXT) - The date of birth.
    *   `Email`: (TEXT) - The email address.
    *   `EmployeePhoto`: (TEXT) - A link to the person's photo.
    *   `RCName`: (TEXT) - The name of the RC.
    *   `HomeTown`: (TEXT) - The home town of the person.
    *   `HousingBlock`: (TEXT) - The housing block.
    *   `FatherName`: (TEXT) - The father's name.
    *   `FatherEmailID`: (TEXT) - The father's email ID.
    *   `FatherMobileNo`: (TEXT) - The father's mobile number.
    *   `MotherName`: (TEXT) - The mother's name.
    *   `MotherEmailID`: (TEXT) - The mother's email ID.
    *   `MotherMobileNo`: (TEXT) - The mother's mobile number.
    *   `BLOODGROUP`: (TEXT) - The blood group.
*   **Table Name:** `employeestudentmaster`
*   **Timestamps:** Disabled.

### FlaggedStudent

*   **Purpose:** Represents a student who has been flagged for some reason.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the flagged student record.
    *   `studentName`: (STRING) - The name of the student.
    *   `studentCvueNo`: (INTEGER) - The CVUE number of the student.
    *   `batch`: (STRING) - The batch of the student.
    *   `rcName`: (STRING) - The name of the RC.
    *   `noOfDays`: (FLOAT) - The number of days the student is flagged for.
    *   `comment`: (TEXT) - A comment about why the student was flagged.
    *   `status`: (TINYINT) - The status of the flag.
*   **Table Name:** `flagged_students`
*   **Timestamps:** `createdAt` and `updatedAt` are enabled.

### Footer

*   **Purpose:** Stores content and signature for a footer.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the footer.
    *   `content`: (TEXT) - The content of the footer.
    *   `signature`: (TEXT) - The signature for the footer.
*   **Table Name:** `footer`
*   **Timestamps:** Disabled.

### LegalDocument

*   **Purpose:** Stores legal documents.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the legal document.
    *   `type`: (STRING) - The type of the document.
    *   `content`: (TEXT) - The content of the document.
*   **Table Name:** `legal_documents`
*   **Timestamps:** `createdAt` and `updatedAt` are enabled.

### Location

*   **Purpose:** Represents a location within an organization.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the location.
    *   `locationName`: (STRING) - The name of the location.
    *   `OrganizationName`: (STRING) - The name of the organization the location belongs to.
    *   `DeviceId`: (INTEGER) - The ID of the device at the location.
*   **Associations:**
    *   Belongs to `Organization` via `OrganizationName`.
    *   Has many `Department`s.

### NightoutLog

*   **Purpose:** Logs student night outs.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the nightout log.
    *   `cvueStudentNumber`: (BIGINT) - The CVUE student number.
    *   `batch`: (STRING) - The batch of the student.
    *   `studentName`: (STRING) - The name of the student.
    *   `gender`: (STRING) - The gender of the student.
    *   `emailId`: (STRING) - The email ID of the student.
    *   `rcName`: (STRING) - The name of the RC.
    *   `inOut`: (STRING) - Whether the student is "IN" or "OUT".
    *   `deviceName`: (STRING) - The name of the device used for punching.
    *   `deviceId`: (STRING) - The ID of the device.
    *   `lastPunchDate`: (DATE) - The date of the last punch.
    *   `fatherEmailId`: (STRING) - The father's email ID.
    *   `motherEmailId`: (STRING) - The mother's email ID.
*   **Table Name:** `NightoutLogs`
*   **Timestamps:** `createdAt` and `updatedAt` are enabled.

### NightoutLogBackup

*   **Purpose:** A backup of the `NightoutLog` table.
*   **Schema:** Same as `NightoutLog`.
*   **Table Name:** `NightoutLogsBackup`
*   **Timestamps:** `createdAt` and `updatedAt` are enabled.

### NightoutReport

*   **Purpose:** Stores reports related to night outs.
*   **Schema:**
    *   `caseNumber`: (STRING, PRIMARY KEY) - The case number of the report.
    *   `studentBatch`: (TEXT) - The batch of the student.
    *   `contactName`: (TEXT) - The name of the contact person.
    *   `contactEmail`: (TEXT) - The email of the contact person.
    *   `cvueStudentNumber`: (BIGINT) - The CVUE student number.
    *   `departureDate`: (TEXT) - The departure date.
    *   `returnDate`: (TEXT) - The return date.
    *   `purposeOfTheVisit`: (TEXT) - The purpose of the visit.
    *   `rcEmail`: (TEXT) - The email of the RC.
    *   `dateTimeOpened`: (TEXT) - The date and time the case was opened.
*   **Table Name:** `nightout_report`
*   **Timestamps:** Disabled.

### Organization

*   **Purpose:** Represents an organization.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the organization.
    *   `name`: (STRING) - The name of the organization.
    *   `address`: (STRING) - The address of the organization.
    *   `phoneNumber`: (STRING) - The phone number of the organization.
    *   `email`: (STRING) - The email of the organization.
    *   `websiteLink`: (STRING) - The website of the organization.
    *   `contactPersonName`: (STRING) - The name of the contact person.
    *   `contactPersonMobile`: (STRING) - The mobile number of the contact person.
    *   `personEmail`: (STRING) - The email of the contact person.
    *   `gstNumber`: (STRING) - The GST number of the organization.
*   **Associations:**
    *   Has many `Location`s.

### PunchLog

*   **Purpose:** Logs punches from a device.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the punch log.
    *   `EmployeeCode`: (STRING) - The employee code.
    *   `PunchTime`: (DATE) - The time of the punch.
    *   `DeviceId`: (INTEGER) - The ID of the device.
    *   `CreatedAt`: (DATE) - The timestamp of when the log was created.
*   **Table Name:** `PunchLog`
*   **Timestamps:** Disabled.

### Queue

*   **Purpose:** Represents a queue of people.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the queue entry.
    *   `EmployeeId`: (STRING) - The ID of the employee.
    *   `EmployeeName`: (STRING) - The name of the employee.
    *   `Gender`: (STRING) - The gender of the person.
    *   `Department`: (STRING) - The department of the person.
    *   `Email`: (STRING) - The email of the person.
    *   `locationName`: (STRING) - The name of the location.
    *   `CounterId`: (INTEGER) - The ID of the counter.
    *   `DeviceId`: (INTEGER) - The ID of the device.
    *   `status`: (STRING) - The status of the person in the queue (e.g., 'WAIT').
*   **Table Name:** `Queue`
*   **Timestamps:** `createdAt` and `updatedAt` are enabled.

### Role

*   **Purpose:** Represents a user role with specific permissions.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the role.
    *   `name`: (STRING, UNIQUE) - The name of the role.
    *   `permissions`: (JSON) - The permissions associated with the role.
    *   `description`: (STRING) - A description of the role.
*   **Hooks:**
    *   `afterCreate`: Logs the creation of a new role in `ActivityTracker`.
    *   `afterDestroy`: Logs the deletion of a role in `ActivityTracker`.

### RoleSetting

*   **Purpose:** Stores settings for a specific role.
*   **Schema:**
    *   `role_id`: (INTEGER, PRIMARY KEY) - The ID of the role.
    *   `setting_key`: (STRING, PRIMARY KEY) - The key of the setting.
    *   `setting_value`: (STRING) - The value of the setting.
*   **Table Name:** `RoleSettings`
*   **Timestamps:** Disabled.
*   **Associations:**
    *   Belongs to `Role` via `role_id`.

### RoomKey

*   **Purpose:** Tracks the issuance and return of room keys.
*   **Schema:**
    *   `Id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the room key record.
    *   `StudentId`: (STRING) - The ID of the student.
    *   `StudentName`: (STRING) - The name of the student.
    *   `RCName`: (STRING) - The name of the RC.
    *   `HousingBlock`: (STRING) - The housing block.
    *   `Issued`: (DATE) - The date the key was issued.
    *   `Returned`: (DATE) - The date the key was returned.
*   **Table Name:** `RoomKey`
*   **Timestamps:** `created_at` and `updated_at` are enabled.

### Setting

*   **Purpose:** Stores general settings for the application.
*   **Schema:**
    *   `setting_key`: (STRING, PRIMARY KEY) - The key of the setting.
    *   `setting_value`: (STRING) - The value of the setting.
*   **Table Name:** `settings`
*   **Timestamps:** Disabled.

### StudentCertificates

*   **Purpose:** Stores information about student certificates.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the certificate.
    *   `Rank`: (STRING) - The rank of the student.
    *   `StudentNum`: (STRING, UNIQUE) - The student number.
    *   `Name`: (STRING) - The name of the student.
    *   `Degree`: (STRING) - The degree of the student.
    *   `AcademicYear`: (STRING) - The academic year.
    *   `Semester`: (STRING) - The semester.
    *   `Dean`: (STRING) - The name of the Dean.
    *   `Gender`: (STRING) - The gender of the student.
    *   `Date`: (DATEONLY) - The date of the certificate.
    *   `Design`: (STRING) - The design of the certificate.
*   **Table Name:** `StudentCertificates`
*   **Timestamps:** Disabled.

### StudentData

*   **Purpose:** A comprehensive model for student data.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the student data record.
    *   `RCName`: (STRING) - The name of the RC.
    *   `Batch`: (STRING) - The batch of the student.
    *   `StudentName`: (STRING) - The name of the student.
    *   `Photo`: (STRING) - A link to the student's photo.
    *   `Status`: (STRING) - The status of the student.
    *   `StudentStatus`: (STRING) - The current status of the student.
    *   `WithDrawnDate`: (DATE) - The date of withdrawal.
    *   `WithDrawnReason`: (STRING) - The reason for withdrawal.
    *   `WithDrawnComment`: (TEXT) - Comments on the withdrawal.
    *   `Gender`: (STRING) - The gender of the student.
    *   `NoOfDays`: (FLOAT) - The number of days.
    *   `DOB`: (DATE) - The date of birth.
    *   `EmailID`: (STRING) - The email ID of the student.
    *   `ContactNo`: (FLOAT) - The contact number of the student.
    *   `HomeTown`: (STRING) - The home town of the student.
    *   `House`: (STRING) - The house of the student.
    *   `HousingBlock`: (STRING) - The housing block of the student.
    *   `HouseCategory`: (STRING) - The category of the house.
    *   `FatherName`: (STRING) - The father's name.
    *   `FatherEmailID`: (STRING) - The father's email ID.
    *   `FatherMobileNo`: (FLOAT) - The father's mobile number.
    *   `MotherName`: (STRING) - The mother's name.
    *   `MotherEmailID`: (STRING) - The mother's email ID.
    *   `MotherMobileNo`: (FLOAT) - The mother's mobile number.
    *   `StudentCvueNo`: (INTEGER) - The CVUE number of the student.
    *   `INOUT`: (STRING) - Whether the student is "IN" or "OUT".
    *   `DeviceName`: (STRING) - The name of the device used for punching.
    *   `LastPunchDate`: (DATE) - The date of the last punch.
    *   `DeviceId`: (FLOAT) - The ID of the device.
    *   `Reported`: (TINYINT) - Whether the student has been reported.
    *   `AccompanyWith`: (INTEGER) - The ID of the person accompanying the student.
*   **Table Name:** `studentdata`
*   **Timestamps:** Disabled.
*   **Hooks:**
    *   `afterCreate`: Logs the creation of a new student in `ActivityTracker`.
    *   `afterDestroy`: Logs the deletion of a student in `ActivityTracker`.

### User

*   **Purpose:** Represents a user of the system.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the user.
    *   `UserID`: (INTEGER, UNIQUE) - The user's ID.
    *   `username`: (STRING) - The username.
    *   `email`: (STRING, UNIQUE) - The user's email address.
    *   `Department`: (STRING) - The user's department.
    *   `CounterId`: (INTEGER) - The ID of the counter the user is associated with. References the `Counters` model.
    *   `password`: (STRING) - The user's hashed password.
    *   `isActive`: (BOOLEAN) - Whether the user is active.
    *   `roleId`: (INTEGER) - The ID of the user's role. References the `Roles` model.
    *   `access_token`: (TEXT) - The user's access token.
    *   `refresh_token`: (TEXT) - The user's refresh token.
    *   `expiry_date`: (DATE) - The expiry date of the tokens.
    *   `two_fa_secret`: (STRING) - The secret for two-factor authentication.
    *   `two_fa_setup`: (BOOLEAN) - Whether two-factor authentication is set up.
    *   `verificationToken`: (STRING) - The token for email verification.
    *   `tokenExpires`: (DATE) - The expiry date of the verification token.
*   **Hooks:**
    *   `beforeCreate`: Hashes the user's password before creating a new user.
    *   `beforeUpdate`: Hashes the user's password before updating the user's password.
    *   `afterCreate`: Logs the creation of a new user in `ActivityTracker`.
    *   `afterDestroy`: Logs the deletion of a user in `ActivityTracker`.
    *   `afterUpdate`: Logs the update of a user's `CounterId` in `ActivityTracker`.

### UserNotificationStatus

*   **Purpose:** Tracks the status of notifications for each user.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the notification status.
    *   `userId`: (INTEGER) - The ID of the user. References the `Users` model.
    *   `activityId`: (INTEGER) - The ID of the activity. References the `ActivityTracker` model.
    *   `isRead`: (BOOLEAN) - Whether the notification has been read.
    *   `isCleared`: (BOOLEAN) - Whether the notification has been cleared.
*   **Timestamps:** `createdAt` and `updatedAt` are enabled.

### WellbeingDeclaration

*   **Purpose:** Stores wellbeing declarations from students.
*   **Schema:**
    *   `id`: (INTEGER, PRIMARY KEY, AUTO_INCREMENT) - Unique identifier for the declaration.
    *   `studentId`: (STRING) - The ID of the student.
    *   `fullName`: (STRING) - The full name of the student.
    *   `email`: (STRING) - The email of the student.
    *   `program`: (STRING) - The program of the student.
    *   `psychologicalConcerns_yes`: (BOOLEAN) - Whether the student has psychological concerns.
    *   `psychologicalConcerns_no`: (BOOLEAN) - Whether the student does not have psychological concerns.
    *   `consultedPsychotherapist_yes`: (BOOLEAN) - Whether the student has consulted a psychotherapist.
    *   `consultedPsychotherapist_no`: (BOOLEAN) - Whether the student has not consulted a psychotherapist.
    *   `currentTreatment_yes`: (BOOLEAN) - Whether the student is currently under treatment.
    *   `currentTreatment_no`: (BOOLEAN) - Whether the student is not currently under treatment.
    *   `wantsCounsellingServices_yes`: (BOOLEAN) - Whether the student wants counselling services.
    *   `wantsCounsellingServices_no`: (BOOLEAN) - Whether the student does not want counselling services.
    *   `learningChallenges_yes`: (BOOLEAN) - Whether the student has learning challenges.
    *   `learningChallenges_no`: (BOOLEAN) - Whether the student does not have learning challenges.
    *   `parentName`: (STRING) - The name of the parent.
    *   `parentContact`: (STRING) - The contact number of the parent.
    *   `parentEmail`: (STRING) - The email of the parent.
    *   `signature`: (TEXT) - The signature of the parent.
    *   `studentSignature`: (TEXT) - The signature of the student.
    *   `consentForm`: (BOOLEAN) - Whether the consent form is signed.
    *   `supportingDocuments`: (TEXT) - Links to supporting documents.
    *   `submissionId`: (STRING, UNIQUE) - The unique ID of the submission.
    *   `submittedAt`: (DATE) - The timestamp of when the form was submitted.
*   **Table Name:** `wellbeing_declarations`
*   **Timestamps:** `createdAt` and `updatedAt` are enabled.
