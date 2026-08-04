# Operations & Setup Guide: FinTrack API 🚀

This document provides complete instructions for starting and stopping your AWS instance, running the project locally or in production, and executing the test suite.

---

## 1. AWS EC2 Instance Lifecycle (Start & Stop)

Your live deployment is hosted on an **AWS EC2** instance. Since you stopped the instance, its state is offline, and any attempts to access Swagger or SSH into it will fail.

Follow the instructions below to activate (start) and deactivate (stop) your instance.

### ⚠️ IMPORTANT: IP Address Changes
> [!WARNING]
> Unless you have allocated and associated an **AWS Elastic IP** to your EC2 instance, **stopping and starting the instance will assign a new public IP address.** 
> If the IP changes, you will need to:
> 1. Note the new IP from the AWS Console.
> 2. Update your SSH commands and the `run.sh` script with the new IP.
> 3. Use the new IP to access Swagger UI (e.g., `http://<NEW_IP>:8080/swagger-ui.html`).

---

### Method A: Via AWS Management Web Console (Recommended)

1. **Log In:** Go to the [AWS Management Console](https://console.aws.amazon.com/) and log in with your credentials.
2. **Navigate to EC2:** Search for **EC2** in the top search bar and click on the **EC2** service.
3. **Go to Instances:** In the left sidebar, under **Instances**, click **Instances**.
4. **Locate Your Instance:** Look for your instance (it might be named `fintrack` or have the IP `18.234.231.225` associated with its history).
5. **To Activate (Start) the Instance:**
   - Check the box next to your instance.
   - Click the **Instance state** dropdown at the top.
   - Click **Start instance**.
   - Wait 1-2 minutes until the status shows as green **Running**.
   - Click on the instance and copy the new **Public IPv4 address** from the details pane at the bottom if it changed.
6. **To Deactivate (Stop) the Instance:**
   - Check the box next to your instance.
   - Click the **Instance state** dropdown.
   - Click **Stop instance** (do *not* click Terminate, as Terminate deletes the VM permanently).

---

### Method B: Via AWS CLI (Command Line)

If you have the **AWS CLI** installed and configured on your local machine, you can manage the instance state directly from your terminal.

1. **Find your Instance ID:**
   ```powershell
   aws ec2 describe-instances --query "Reservations[*].Instances[*].{InstanceId:InstanceId,PublicIpAddress:PublicIpAddress,State:State.Name}" --output table
   ```
2. **Start the Instance:**
   ```powershell
   aws ec2 start-instances --instance-ids <YOUR_INSTANCE_ID>
   ```
3. **Stop the Instance:**
   ```powershell
   aws ec2 stop-instances --instance-ids <YOUR_INSTANCE_ID>
   ```

---

## 2. Connecting to Your AWS Instance via SSH

Once the instance is **Running**, you can connect to it using your PEM key file (`fin.pem`).

1. Open a terminal (Git Bash, WSL, command prompt, or PowerShell).
2. Run the SSH command using your key (adjust the IP address if it changed):
   ```bash
   ssh -i "C:/Users/Asus/OneDrive/Desktop/cloud/fin.pem" ubuntu@18.234.231.225
   ```

### 🔒 Troubleshooting Key Permissions (SSH Error: "Unprotected Private Key File")
If SSH refuses to connect because your `.pem` key file has too open permissions, restrict the permissions:

- **On macOS/Linux/WSL:**
  ```bash
  chmod 400 "C:/Users/Asus/OneDrive/Desktop/cloud/fin.pem"
  ```
- **On Windows (PowerShell):**
  Run the following commands to strip inherited permissions and grant exclusive read access to your Windows user:
  ```powershell
  icacls "C:\Users\Asus\OneDrive\Desktop\cloud\fin.pem" /inheritance:r
  icacls "C:\Users\Asus\OneDrive\Desktop\cloud\fin.pem" /grant:r "$($env:USERNAME):R"
  ```

---

## 3. How to Run the Project

### Option A: Local Development via Docker Compose (Recommended)
Docker Compose spins up both the **PostgreSQL 15** database container and the **Spring Boot** application container, linking them automatically.

1. Ensure Docker Desktop is running locally.
2. In the root of the project, make sure you have configured your `.env` file (copied from `.env.example`):
   ```bash
   cp .env.example .env
   ```
3. Build and launch the containers:
   ```bash
   # Build and run in the foreground (shows logs in real-time)
   docker-compose up --build

   # Or run in detached mode (background)
   docker-compose up -d --build
   ```
4. Access the application:
   - **Swagger UI:** [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)
   - **Health Check Endpoint:** [http://localhost:8080/actuator/health](http://localhost:8080/actuator/health)
5. **To Shutdown local containers:**
   ```bash
   docker-compose down
   ```

---

### Option B: Local Development Natively (Maven)
Use this option if you want to run the project without containerizing the Java application.

1. **Pre-requisite:** Ensure you have **PostgreSQL** running locally on port `5432` with a database named `fintrack` and appropriate credentials.
2. **Environment Variables:** Make sure you set your environment variables or update `.env` to match your local database settings.
3. **Build the project:**
   ```bash
   mvn clean package -DskipTests
   ```
4. **Run the jar:**
   ```bash
   java -jar target/fintrack-0.0.1-SNAPSHOT.jar
   ```

---

## 4. How to Test the Project

FinTrack has a comprehensive unit and integration test suite (31 tests) that verifies authentication flows, fraud logic, and transaction bounds. 

> [!NOTE]
> The test suite is configured to use an **in-memory H2 database** under the `test` profile. You **do not** need PostgreSQL running to run the test suite.

### Run standard tests:
```bash
mvn clean test -Dspring.profiles.active=test
```

### Run tests with Coverage Report (JaCoCo):
The project enforces a **minimum 80% coverage check** on business logic packages. To run tests and generate a visual HTML report:
```bash
mvn clean test jacoco:report
```
- The coverage report is generated at: `target/site/jacoco/index.html`
- Open this file in any web browser to view exactly which lines were executed.

### Use the Debug Script (Windows):
For Windows users, the root directory contains a `debug.bat` file. It runs the maven test suite in silent mode and writes all logs to `test_output.txt`:
```cmd
debug.bat
```
- Check the generated `test_output.txt` in your project root to see test results.

---

## 5. Deployment on AWS EC2

When you want to deploy code changes to your AWS instance:

1. **Push code to your GitHub Repository:**
   GitHub Actions CI/CD pipeline (`.github/workflows/ci-cd.yml`) will automatically trigger, pull the code, check styling rules, and run the test suite. If any test fails, the build is blocked.
2. **Deploy via Docker on EC2:**
   SSH into your EC2 instance (see Section 2), navigate to your deployed project folder, and run:
   ```bash
   # Pull the latest changes from Git
   git pull origin main

   # Re-build and restart containers
   docker-compose down
   docker-compose up -d --build
   ```
