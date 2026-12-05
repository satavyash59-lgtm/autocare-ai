# AutoCare AI — Intelligent Vehicle Maintenance Assistant

AutoCare AI is an AI-powered vehicle maintenance assistant designed to help users understand vehicle maintenance requirements, interpret dashboard warning lights, and manage vehicle service bookings.

The application combines an interactive web frontend, a FastAPI backend, a Google Gemini-powered AI agent, and AWS cloud services for persistent data storage and deployment.

## Features

- **AI Vehicle Assistant:** Ask vehicle maintenance and troubleshooting questions.
- **Service Due Calculator:** Calculate distance travelled since the last service and estimate the next service requirement.
- **Warning Light Explanation:** Understand common dashboard warning lights and recommended actions.
- **Vehicle Management:** Register and manage vehicle information.
- **Service Booking:** Submit vehicle service booking requests.
- **Cloud Data Storage:** Store vehicle and booking records using Amazon DynamoDB.
- **AI Fallback:** Provides local assistance for supported maintenance calculations and warning-light explanations when Gemini is unavailable.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Python, FastAPI |
| AI | Google Gemini, Google ADK |
| Database | Amazon DynamoDB |
| Containerization | Docker |
| CI/CD | Jenkins |
| Source Control | Git, GitHub |
| Container Registry | Amazon ECR |
| Cloud Infrastructure | AWS EC2 |
| Secrets Management | AWS Secrets Manager |

## System Architecture

```mermaid
flowchart TD
    A[User] --> B[HTML / CSS / JavaScript Frontend]
    B --> C[FastAPI Backend]
    C --> D[Google ADK Agent]
    D --> E[Google Gemini]
    D --> F[Maintenance Tools]
    C --> G[Amazon DynamoDB]
    F --> H[Local Assistant Fallback]

    I[GitHub Repository] --> J[Jenkins CI/CD]
    J --> K[Docker Image]
    K --> L[Amazon ECR]
    L --> M[AWS EC2]
    M --> C

    N[AWS Secrets Manager] --> M
```

## Application Workflow

1. Users interact with the AutoCare AI web interface.
2. The frontend sends requests to the FastAPI backend.
3. The backend processes requests through the AI agent and its maintenance tools.
4. Google Gemini handles supported conversational requests when available.
5. Local fallback functionality supports selected vehicle maintenance tasks.
6. Vehicle and booking information is stored in Amazon DynamoDB.
7. The application is packaged into a Docker container and deployed to AWS EC2.

## CI/CD Pipeline

AutoCare AI uses Jenkins to automate application deployment.

The pipeline follows these stages:

1. **Checkout:** Retrieve application source code from GitHub.
2. **Validation:** Check Python and JavaScript syntax.
3. **Docker Build:** Build the application container image.
4. **Amazon ECR:** Push the Docker image to the AWS container registry.
5. **AWS EC2 Deployment:** Pull the image and deploy the updated application.
6. **Health Check:** Verify that the application responds successfully.

Jenkins uses SCM polling to detect new GitHub commits and automatically initiate pipeline execution.

## AWS Infrastructure

The application uses the following AWS services:

- **Amazon EC2:** Hosts the Dockerized application.
- **Amazon ECR:** Stores Docker container images.
- **Amazon DynamoDB:** Stores vehicle and booking records.
- **AWS Secrets Manager:** Securely stores the Gemini API key.
- **IAM:** Controls access between AWS services.

## Project Structure

```text
autocare-ai/
│
├── backend/
│   ├── main.py
│   └── agents/
│       ├── agent.py
│       └── tools.py
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
│
├── backup-ui/
│
├── Dockerfile
├── Jenkinsfile
├── requirements.txt
├── .dockerignore
├── .gitignore
└── README.md
```

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/satavyash59-lgtm/autocare-ai.git
cd autocare-ai
```

### 2. Create a virtual environment

```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure environment variables

Configure the required Gemini API key using an environment variable or a local `.env` file.

Never commit API keys or other credentials to GitHub.

For AWS-backed functionality, configure AWS credentials and the required IAM permissions.

### 5. Start the backend

```bash
uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

### 6. Open the application

Visit:

```text
http://localhost:8000
```

Health endpoint:

```text
http://localhost:8000/health
```

## API Overview

| Endpoint | Purpose |
|---|---|
| `GET /health` | Application health check |
| `POST /api/chat` | Send a message to the AI assistant |
| `/api/vehicles` | Vehicle management |
| `/api/bookings` | Service booking management |

## Security

- API keys are managed through AWS Secrets Manager in the cloud deployment.
- Sensitive environment files are excluded from Git using `.gitignore`.
- AWS IAM roles provide controlled access to cloud resources.
- Credentials should never be committed to the repository.

## Project Objective

The objective of AutoCare AI is to demonstrate how AI agents, web application development, cloud databases, containerization, and automated CI/CD deployment can be integrated into a practical vehicle maintenance application.

## Author

**Yash Satav**

Computer Engineering | Cloud & DevOps

GitHub: [satavyash59-lgtm](https://github.com/satavyash59-lgtm)
\nDeployment test: Elastic IP verified after EC2 reboot.
CI/CD pipeline verification
Hello
