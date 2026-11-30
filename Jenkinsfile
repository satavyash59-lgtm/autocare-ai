pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 25, unit: 'MINUTES')
    }

    environment {
        AWS_REGION = 'ap-south-1'
        AWS_ACCOUNT_ID = '970076635352'
        ECR_REPOSITORY = 'autocare-ai'
        ECR_URI = '970076635352.dkr.ecr.ap-south-1.amazonaws.com/autocare-ai'

        EC2_HOST = '13.203.190.25'
        EC2_USER = 'ubuntu'
        SSH_KEY = '/var/lib/jenkins/.ssh/autocare_jenkins_deploy'
    }

    stages {

        stage('Checkout') {
            steps {
                echo 'Source code checked out from GitHub.'
            }
        }

        stage('Validate') {
            steps {
                sh '''
                    set -e
                    python3 -m py_compile backend/main.py
                    node --check frontend/script.js
                    echo "Python and JavaScript validation passed."
                '''
            }
        }

        stage('Build Docker Image') {
            steps {
                sh '''
                    docker build \
                      -t autocare-ai:${BUILD_NUMBER} \
                      -t autocare-ai:latest .
                '''
            }
        }

        stage('Push to Amazon ECR') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'aws-autocare',
                        usernameVariable: 'AWS_ACCESS_KEY_ID',
                        passwordVariable: 'AWS_SECRET_ACCESS_KEY'
                    )
                ]) {
                    sh '''
                        set -e
                        set +x

                        export AWS_DEFAULT_REGION="$AWS_REGION"

                        aws ecr get-login-password \
                          --region "$AWS_REGION" \
                        | docker login \
                          --username AWS \
                          --password-stdin "$ECR_URI"

                        docker tag autocare-ai:${BUILD_NUMBER} \
                          "$ECR_URI:${BUILD_NUMBER}"

                        docker tag autocare-ai:latest \
                          "$ECR_URI:latest"

                        docker push "$ECR_URI:${BUILD_NUMBER}"
                        docker push "$ECR_URI:latest"

                        docker logout "$ECR_URI"
                    '''
                }
            }
        }

        stage('Deploy to AWS EC2') {
            steps {
                sh '''
                    set -e

                    ssh -i "$SSH_KEY" \
                      -o BatchMode=yes \
                      -o StrictHostKeyChecking=yes \
                      "$EC2_USER@$EC2_HOST" \
                      "bash -s -- '$BUILD_NUMBER' '$ECR_URI' '$AWS_REGION'" <<'REMOTE'

                    set -euo pipefail

                    IMAGE_TAG="$1"
                    ECR_URI="$2"
                    AWS_REGION="$3"

                    IMAGE="$ECR_URI:$IMAGE_TAG"

                    echo "Logging in to Amazon ECR..."

                    aws ecr get-login-password \
                      --region "$AWS_REGION" \
                    | sudo docker login \
                      --username AWS \
                      --password-stdin "$ECR_URI"

                    echo "Pulling deployment image..."

                    sudo docker pull "$IMAGE"

                    echo "Retrieving Gemini API key from Secrets Manager..."

                    SECRET_STRING="$(aws secretsmanager get-secret-value \
                      --secret-id autocare/gemini-api-key \
                      --region "$AWS_REGION" \
                      --query SecretString \
                      --output text)"

                    GOOGLE_API_KEY="$(printf '%s' "$SECRET_STRING" | python3 -c '
import json
import sys

value = sys.stdin.read()

try:
    data = json.loads(value)
    if isinstance(data, dict):
        value = data.get("GOOGLE_API_KEY", value)
except json.JSONDecodeError:
    pass

print(value)
')"

                    if [ -z "$GOOGLE_API_KEY" ]; then
                        echo "Gemini API key could not be retrieved."
                        exit 1
                    fi

                    echo "Replacing previous application container..."

                    sudo docker rm -f autocare-container 2>/dev/null || true

                    sudo docker run -d \
                      --name autocare-container \
                      --restart unless-stopped \
                      -p 80:8000 \
                      -e GOOGLE_API_KEY="$GOOGLE_API_KEY" \
                      -e AWS_DEFAULT_REGION="$AWS_REGION" \
                      "$IMAGE"

                    unset GOOGLE_API_KEY SECRET_STRING

                    echo "Checking application health..."

                    for attempt in $(seq 1 20); do
                        if curl -fsS http://localhost/health >/dev/null; then
                            echo "AutoCare AI deployment successful!"
                            exit 0
                        fi

                        sleep 3
                    done

                    echo "Deployment health check failed."
                    sudo docker logs --tail 50 autocare-container
                    exit 1

REMOTE
                '''
            }
        }
    }

    post {
        success {
            echo 'AutoCare AI successfully built, pushed and deployed to AWS EC2!'
        }

        failure {
            echo 'Pipeline failed. Check the Jenkins console output.'
        }
    }
}
