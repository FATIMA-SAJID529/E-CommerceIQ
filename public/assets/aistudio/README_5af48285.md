\# CommerceIQ

\### Historical E-Commerce Big Data Analytics and AI-Powered Business Intelligence



\## 1. Project Overview

CommerceIQ is a big data analytics and business intelligence project built using the Brazilian Olist e-commerce dataset. It transforms historical e-commerce data into meaningful business insights through data engineering, analytics, machine learning, and AI-powered assistance.



\## 2. Key Features

\- Executive business performance overview.

\- Sales and operations analytics.

\- Customer segmentation and RFM analysis.

\- Customer retention and repeat-purchase analysis.

\- Review sentiment and customer feedback intelligence.

\- AI Business Assistant powered by six specialized LangGraph agents.

\- Agent Control Room for monitoring agent activity.

\- System and Data health monitoring.

\- Apache Spark-based data processing.

\- Hadoop HDFS and Apache Kafka service integration.



\## 3. Dashboard Pages

1\. Executive Overview

2\. Sales \& Operations

3\. Customer Intelligence

4\. Review Intelligence

5\. AI Business Assistant

6\. Agent Control Room

7\. System \& Data



\## 4. Technology Stack

\- Python 3.11

\- Streamlit

\- Apache Spark / PySpark

\- Apache Hadoop / HDFS

\- Apache Kafka

\- LangGraph

\- LangChain Core

\- Pandas and NumPy

\- Scikit-learn

\- Altair

\- SQLGlot

\- PyArrow



\## 5. Project Structure

\- `config/` – Dataset and agent configurations.

\- `dashboard/` – Streamlit dashboard application.

\- `data/` – Raw, processed, curated, and streaming datasets.

\- `models/` – Trained machine learning models.

\- `reports/` – Generated analytical reports.

\- `src/` – Analytics, agents, ingestion, machine learning, and streaming modules.

\- `tests/` – Project tests.

\- `start\_commerceiq.ps1` – Supporting infrastructure startup script.

\- `requirements.txt` – Python dependencies.



\## 6. System Requirements

\- Windows operating system.

\- Python 3.11.

\- Anaconda or Miniconda.

\- Java 11.

\- Apache Hadoop 3.3.6.

\- Apache Spark 3.5.7.

\- Apache Kafka 3.9.2.

\- Minimum 8 GB RAM recommended.



The startup script currently uses the configured installation paths on the development machine. Update those paths if the software is installed elsewhere.



\## 7. Environment Setup

Open Anaconda Prompt and execute:



```cmd

conda create -n pyspark311 python=3.11 -y

conda activate pyspark311

cd /d G:\\CommerceIQ\_Deployment

pip install -r requirements.txt

```



Configure Java, Hadoop, Spark, and Kafka paths according to your system.



\## 8. Running the Dashboard

Activate the environment and run:



```cmd

conda activate pyspark311

cd /d G:\\CommerceIQ\_Deployment

streamlit run dashboard\\app.py

```



Open the local address displayed by Streamlit, normally:



`http://localhost:8501`



\## 9. Starting Infrastructure Services

Where the configured infrastructure paths are available, run the supporting PowerShell startup script:



```powershell

powershell -ExecutionPolicy Bypass -File .\\start\_commerceiq.ps1

```



The script starts and checks the configured HDFS, ZooKeeper, and Kafka services.



\## 10. Running Tests

From the project directory:



```cmd

set PYTHONPATH=%CD%

pytest -q

```



\## 11. Project Purpose

CommerceIQ demonstrates how big data technologies, machine learning, and multi-agent AI systems can support data-driven decision-making in e-commerce businesses.



\*\*Project:\*\* CommerceIQ  

\*\*Type:\*\* Academic Semester Project  

\*\*Domain:\*\* Artificial Intelligence, Big Data Analytics, and Business Intelligence



