pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 20, unit: 'MINUTES')
    }

    environment {
        AWS_REGION = 'ap-south-1'
        AWS_ACCOUNT_ID = '970076635352'
        ECR_REPOSITORY = 'autocare-ai'
        ECR_URI = '970076635352.dkr.ecr.ap-south-1.amazonaws.com/autocare-ai'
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
    }

    post {
        success {
            echo 'AutoCare AI successfully pushed to Amazon ECR!'
        }

        failure {
            echo 'Pipeline failed. Check the Jenkins console output.'
        }
    }
}
