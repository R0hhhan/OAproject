#!/bin/bash

# Simple deployment script for Online Judge Load Balancer System

#chmod +x deploy.sh


# Configuration

LOAD_BALANCER_PORT=3000
WORKER_PORTS=(3001 3002 3003 3004)

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Create directories
setup_directories() {
    mkdir -p logs pids
    echo -e "${GREEN}Directories created${NC}"
}

# Check if port is available
check_port() {
    port=$1
    if netstat -an 2>/dev/null | grep ":$port " >/dev/null 2>&1; then
        echo -e "${RED}Port $port is already in use${NC}"
        return 1
    else
        echo -e "${GREEN}Port $port is available${NC}"
        return 0
    fi
}

# Start worker
start_worker() {
    port=$1
    worker_id=$2
    
    echo -e "${YELLOW}Starting Worker $worker_id on port $port...${NC}"
    
    WORKER_ID=$worker_id PORT=$port nohup nodemon worker.js > "logs/worker_${worker_id}.log" 2>&1 &
    pid=$!
    echo $pid > "pids/worker_${worker_id}.pid"
    
    sleep 2
    if ps -p $pid > /dev/null 2>&1; then
        echo -e "${GREEN}Worker $worker_id started successfully (PID: $pid)${NC}"
        return 0
    else
        echo -e "${RED}Worker $worker_id failed to start${NC}"
        if [ -f "logs/worker_${worker_id}.log" ]; then
            echo "Error log:"
            cat "logs/worker_${worker_id}.log"
        fi
        return 1
    fi
}

# Start load balancer
start_load_balancer() {
    echo -e "${YELLOW}Starting Load Balancer on port $LOAD_BALANCER_PORT...${NC}"
    
    PORT=$LOAD_BALANCER_PORT nohup nodemon server.js > "logs/load_balancer.log" 2>&1 &
    pid=$!
    echo $pid > "pids/load_balancer.pid"
    
    sleep 3
    if ps -p $pid > /dev/null 2>&1; then
        echo -e "${GREEN}Load Balancer started successfully (PID: $pid)${NC}"
        return 0
    else
        echo -e "${RED}Load Balancer failed to start${NC}"
        if [ -f "logs/load_balancer.log" ]; then
            echo "Error log:"
            cat logs/load_balancer.log
        fi
        return 1
    fi
}

# Stop all services
stop_services() {
    echo -e "${YELLOW}Stopping all services...${NC}"
    
    # Stop load balancer
    if [ -f "pids/load_balancer.pid" ]; then
        pid=$(cat "pids/load_balancer.pid")
        if ps -p $pid > /dev/null 2>&1; then
            kill $pid
            echo -e "${GREEN}Load Balancer stopped${NC}"
        fi
        rm -f "pids/load_balancer.pid"
    fi
    
    # Stop workers
    for i in {1..4}; do
        if [ -f "pids/worker_${i}.pid" ]; then
            pid=$(cat "pids/worker_${i}.pid")
            if ps -p $pid > /dev/null 2>&1; then
                kill $pid
                echo -e "${GREEN}Worker $i stopped${NC}"
            fi
            rm -f "pids/worker_${i}.pid"
        fi
    done
}

# Show status
show_status() {
    echo -e "${YELLOW}Service Status:${NC}"
    
    # Check load balancer
    if [ -f "pids/load_balancer.pid" ]; then
        pid=$(cat "pids/load_balancer.pid")
        if ps -p $pid > /dev/null 2>&1; then
            echo -e "${GREEN}✓ Load Balancer (PID: $pid, Port: $LOAD_BALANCER_PORT) - Running${NC}"
        else
            echo -e "${RED}✗ Load Balancer - Not Running${NC}"
        fi
    else
        echo -e "${RED}✗ Load Balancer - Not Running${NC}"
    fi
    
    # Check workers
    for i in {1..4}; do
        port=${WORKER_PORTS[$((i-1))]}
        
        if [ -f "pids/worker_${i}.pid" ]; then
            pid=$(cat "pids/worker_${i}.pid")
            if ps -p $pid > /dev/null 2>&1; then
                echo -e "${GREEN}✓ Worker $i (PID: $pid, Port: $port) - Running${NC}"
            else
                echo -e "${RED}✗ Worker $i (Port: $port) - Not Running${NC}"
            fi
        else
            echo -e "${RED}✗ Worker $i (Port: $port) - Not Running${NC}"
        fi
    done
}

# Test system
test_system() {
    echo -e "${YELLOW}Testing system...${NC}"
    
    # Test health endpoint
    echo "Testing health endpoint..."
    if command -v curl > /dev/null; then
        curl -s http://localhost:$LOAD_BALANCER_PORT/health || echo "Health check failed"
    else
        echo "curl not found, skipping tests"
    fi
    
    echo
    echo "System URLs:"
    echo "  Load Balancer: http://localhost:$LOAD_BALANCER_PORT"
    echo "  Health Check:  http://localhost:$LOAD_BALANCER_PORT/health"
    echo "  Stats:         http://localhost:$LOAD_BALANCER_PORT/stats"
}

# Show logs
show_logs() {
    echo -e "${YELLOW}Recent logs:${NC}"
    
    echo -e "${GREEN}=== Load Balancer Logs ===${NC}"
    if [ -f "logs/load_balancer.log" ]; then
        tail -20 logs/load_balancer.log
    else
        echo "No load balancer logs found"
    fi
    
    for i in {1..4}; do
        echo -e "${GREEN}=== Worker $i Logs ===${NC}"
        if [ -f "logs/worker_${i}.log" ]; then
            tail -10 "logs/worker_${i}.log"
        else
            echo "No worker $i logs found"
        fi
    done
}

# Main script
case "$1" in
    start)
        echo "🚀 Starting Online Judge Load Balancer System"
        setup_directories
        
        # Check ports
        echo "Checking port availability..."
        all_good=true
        
        if ! check_port $LOAD_BALANCER_PORT; then
            all_good=false
        fi
        
        for port in "${WORKER_PORTS[@]}"; do
            if ! check_port $port; then
                all_good=false
            fi
        done
        
        if [ "$all_good" = false ]; then
            echo -e "${RED}Some ports are not available${NC}"
            exit 1
        fi
        
        # Start workers
        for i in {1..4}; do
            port=${WORKER_PORTS[$((i-1))]}
            if ! start_worker $port $i; then
                echo -e "${RED}Failed to start worker $i${NC}"
                exit 1
            fi
        done
        
        # Start load balancer
        if ! start_load_balancer; then
            echo -e "${RED}Failed to start load balancer${NC}"
            exit 1
        fi
        
        echo -e "${GREEN}🎉 All services started successfully!${NC}"
        echo -e "${YELLOW}Load Balancer running on: http://localhost:$LOAD_BALANCER_PORT${NC}"
        ;;
        
    stop)
        stop_services
        ;;
        
    restart)
        stop_services
        sleep 2
        $0 start
        ;;
        
    status)
        show_status
        ;;
        
    test)
        test_system
        ;;
        
    logs)
        show_logs
        ;;
        
    *)
        echo "Usage: $0 {start|stop|restart|status|test|logs}"
        echo
        echo "Commands:"
        echo "  start   - Start all services"
        echo "  stop    - Stop all services" 
        echo "  restart - Restart all services"
        echo "  status  - Show service status"
        echo "  test    - Test the system"
        echo "  logs    - Show recent logs"
        ;;
esac
