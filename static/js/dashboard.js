// Simple dashboard.js - Core functionality only

// Safe localStorage access
function safeGetLocalStorage(key, defaultValue = []) {
    try {
        const item = localStorage.getItem(key);
        return item ? JSON.parse(item) : defaultValue;
    } catch (error) {
        console.error('Error reading from localStorage:', error);
        return defaultValue;
    }
}

let analysisHistory = safeGetLocalStorage('analysisHistory', []);

// Global error handler
window.addEventListener('error', (event) => {
    console.error('Global error caught:', event.error);
    console.error('Error details:', {
        message: event.error?.message,
        stack: event.error?.stack,
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno
    });
});

// Global unhandled promise rejection handler
window.addEventListener('unhandledrejection', (event) => {
    console.error('Unhandled promise rejection:', event.reason);
    event.preventDefault();
});

document.addEventListener('DOMContentLoaded', () => {
    try {
        initializeFileUpload();
        initializeCharts();
        initializeAdvancedCharts();
        initializeIoTMonitoring();
        
        // Load initial data
        setTimeout(() => {
            loadWeatherData();
            loadAnalytics();
            loadEnvironmentalData();
            loadFinancialData();
            refreshAllCharts();
        }, 1000);
    } catch (error) {
        console.error('Error during initialization:', error);
    }
});

function initializeFileUpload() {
    const fileInput = document.getElementById('fileInput');
    const dropArea = document.getElementById('dropArea');
    const uploadForm = document.getElementById('uploadForm');
    const resultCard = document.getElementById('resultCard');
    const loadingOverlay = document.getElementById('loadingOverlay');
    const errorAlert = document.getElementById('errorAlert');
    
    // Check if required elements exist
    if (!fileInput || !dropArea || !uploadForm) {
        console.error('Required upload elements not found');
        return;
    }

    // Drag and drop functionality
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropArea.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        dropArea.addEventListener(eventName, highlight, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropArea.addEventListener(eventName, unhighlight, false);
    });

    function highlight(e) {
        dropArea.classList.add('border-teal-400', 'bg-teal-50');
    }

    function unhighlight(e) {
        dropArea.classList.remove('border-teal-400', 'bg-teal-50');
    }

    dropArea.addEventListener('drop', handleDrop, false);

    function handleDrop(e) {
        const dt = e.dataTransfer;
        const files = dt.files;
        fileInput.files = files;
        handleFiles(files);
    }

    dropArea.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

    function handleFiles(files) {
        if (files.length > 0) {
            const file = files[0];
            if (file.type.startsWith('image/')) {
                showPreview(file);
            } else {
                showError('Please select a valid image file.');
            }
        }
    }

    function showPreview(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const previewContainer = document.getElementById('imagePreview');
            const previewImage = document.getElementById('previewImage');
            if (previewContainer && previewImage) {
                previewImage.src = e.target.result;
                previewContainer.classList.remove('hidden');
            }
        };
        reader.readAsDataURL(file);
    }

    uploadForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const formData = new FormData();
        const file = fileInput.files[0];
        
        if (!file) {
            showError('Please select an image file.');
            return;
        }
        
        formData.append('file', file);
        showLoading();
        
        try {
            const response = await fetch('/analyze', {
                method: 'POST',
                body: formData
            });
            
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
            }
            
            const result = await response.json();
            
            if (result.success || result.dustiness !== undefined) {
                showResult(result);
                updateAdditionalData(result.dustiness);
            } else {
                showError(result.error || 'Analysis failed');
            }
        } catch (error) {
            console.error('Upload error:', error);
            showError(error.message || 'Upload failed. Please try again.');
        }
        
        hideLoading();
    });

    function showLoading() {
        if (loadingOverlay) {
            loadingOverlay.classList.remove('hidden');
        }
    }

    function hideLoading() {
        if (loadingOverlay) {
            loadingOverlay.classList.add('hidden');
        }
    }

    function showResult(result) {
        hideLoading();
        if (resultCard) {
            resultCard.classList.remove('hidden');
            resultCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        
        // Update UI with results
        updateResultUI(result);
        
        // Add to history
        addToHistory(result);
    }

    function updateResultUI(result) {
        // Check if result is valid
        if (!result || typeof result.dustiness === 'undefined') {
            console.error('Invalid result data:', result);
            return;
        }
        
        // Update dustiness display
        const dustinessEl = document.getElementById('dustiness');
        if (dustinessEl) {
            dustinessEl.textContent = result.dustiness + '%';
            dustinessEl.className = getDustinessClass(result.dustiness);
        }
        
        // Update confidence
        const confidenceEl = document.getElementById('confidence');
        if (confidenceEl && result.confidence !== undefined) {
            confidenceEl.textContent = (result.confidence * 100).toFixed(1) + '%';
        }
        
        // Update image preview
        const imagePreview = document.getElementById('resultImage');
        if (imagePreview && result.image_path) {
            imagePreview.src = '/static/' + result.image_path;
            imagePreview.style.display = 'block';
        }
        
        // Update dust pattern analysis
        const dustPatternEl = document.getElementById('dustPatternText');
        if (dustPatternEl && result.dust_pattern) {
            dustPatternEl.textContent = result.dust_pattern;
        }
        
        // Update recommendation text
        const recommendationEl = document.getElementById('recommendationText');
        if (recommendationEl && result.recommendation) {
            recommendationEl.textContent = result.recommendation;
        }
        
        // Update status badge
        updateStatusBadge(result.dustiness);
    }

    function getDustinessClass(dustiness) {
        if (typeof dustiness !== 'number' || isNaN(dustiness)) {
            return 'text-gray-600 font-bold text-2xl';
        }
        if (dustiness < 20) return 'text-green-600 font-bold text-2xl';
        if (dustiness < 40) return 'text-yellow-600 font-bold text-2xl';
        return 'text-red-600 font-bold text-2xl';
    }

    function updateStatusBadge(dustiness) {
        const statusBadge = document.getElementById('statusBadge');
        if (!statusBadge) return;
        
        if (typeof dustiness !== 'number' || isNaN(dustiness)) {
            statusBadge.textContent = 'Unknown';
            statusBadge.className = 'px-3 py-1 rounded-full text-sm font-medium bg-gray-100 text-gray-800';
            return;
        }
        
        let status, color;
        if (dustiness < 20) {
            status = 'Clean';
            color = 'bg-green-100 text-green-800';
        } else if (dustiness < 40) {
            status = 'Moderate';
            color = 'bg-yellow-100 text-yellow-800';
        } else {
            status = 'Dirty';
            color = 'bg-red-100 text-red-800';
        }
        
        statusBadge.textContent = status;
        statusBadge.className = `px-3 py-1 rounded-full text-sm font-medium ${color}`;
    }

    function showError(message) {
        hideLoading();
        if (errorAlert) {
            errorAlert.textContent = message || 'An error occurred';
            errorAlert.classList.remove('hidden');
            setTimeout(() => errorAlert.classList.add('hidden'), 5000);
        } else {
            // Fallback: use console and alert if error alert element not found
            console.error('Error:', message);
            alert('Error: ' + (message || 'An error occurred'));
        }
    }
}

function initializeCharts() {
    // Simple chart initialization - just create basic charts
    if (typeof ApexCharts !== 'undefined') {
        try {
            // Initialize gauge chart for dust level
            const gaugeElement = document.getElementById('gaugeChart');
            if (gaugeElement) {
                window.gaugeChart = new ApexCharts(gaugeElement, {
                    series: [0],
                    chart: { 
                        type: 'radialBar', 
                        height: 200,
                        background: 'transparent'
                    },
                    plotOptions: {
                        radialBar: {
                            startAngle: -135,
                            endAngle: 135,
                            hollow: { size: '70%' },
                            track: { background: '#374151' },
                            dataLabels: {
                                name: { show: false },
                                value: { 
                                    fontSize: '20px', 
                                    color: '#60A5FA',
                                    formatter: function(val) {
                                        return val + '%';
                                    }
                                }
                            }
                        }
                    },
                    fill: { colors: ['#60A5FA'] },
                    stroke: { lineCap: 'round' }
                });
                window.gaugeChart.render();
            }

            // Initialize power chart
            const powerElement = document.getElementById('powerChart');
            if (powerElement) {
                window.powerChart = new ApexCharts(powerElement, {
                    series: [0],
                    chart: { 
                        type: 'radialBar', 
                        height: 200,
                        background: 'transparent'
                    },
                    plotOptions: {
                        radialBar: {
                            startAngle: -135,
                            endAngle: 135,
                            hollow: { size: '70%' },
                            track: { background: '#374151' },
                            dataLabels: {
                                name: { show: false },
                                value: { 
                                    fontSize: '20px', 
                                    color: '#FBBF24',
                                    formatter: function(val) {
                                        return val + '%';
                                    }
                                }
                            }
                        }
                    },
                    fill: { colors: ['#FBBF24'] },
                    stroke: { lineCap: 'round' }
                });
                window.powerChart.render();
            }

            // Initialize trend chart
            const trendElement = document.getElementById('trendChart');
            if (trendElement) {
                window.trendChart = new ApexCharts(trendElement, {
                    series: [{ name: 'Dust Level', data: [] }],
                    chart: { 
                        type: 'line', 
                        height: 200,
                        background: 'transparent'
                    },
                    xaxis: { 
                        categories: [],
                        labels: { style: { colors: '#9CA3AF' } }
                    },
                    yaxis: {
                        labels: { style: { colors: '#9CA3AF' } }
                    },
                    colors: ['#60A5FA'],
                    grid: {
                        borderColor: '#374151'
                    }
                });
                window.trendChart.render();
            }

            // Initialize dust type chart
            const dustTypeElement = document.getElementById('dustTypeChart');
            if (dustTypeElement) {
                window.dustTypeChart = new ApexCharts(dustTypeElement, {
                    series: [44, 55, 13, 43],
                    chart: { 
                        type: 'donut', 
                        height: 200,
                        background: 'transparent'
                    },
                    labels: ['Sand', 'Pollen', 'Bird Droppings', 'Other'],
                    colors: ['#F59E0B', '#10B981', '#EF4444', '#8B5CF6'],
                    legend: {
                        labels: { colors: '#9CA3AF' }
                    },
                    plotOptions: {
                        pie: {
                            donut: {
                                size: '70%'
                            }
                        }
                    }
                });
                window.dustTypeChart.render();
            }

            // Initialize dustiness chart (dust vs power comparison)
            const dustinessElement = document.getElementById('dustinessChart');
            if (dustinessElement) {
                window.dustinessChart = new ApexCharts(dustinessElement, {
                    series: [
                        { name: 'Dust Level', data: [0] },
                        { name: 'Power Potential', data: [100] }
                    ],
                    chart: { 
                        type: 'bar', 
                        height: 200,
                        background: 'transparent',
                        stacked: false
                    },
                    xaxis: { 
                        categories: ['Current'],
                        labels: { style: { colors: '#9CA3AF' } }
                    },
                    yaxis: {
                        labels: { style: { colors: '#9CA3AF' } }
                    },
                    colors: ['#EF4444', '#10B981'],
                    grid: {
                        borderColor: '#374151'
                    },
                    legend: {
                        labels: { colors: '#9CA3AF' }
                    }
                });
                window.dustinessChart.render();
            }

            // Initialize forecast chart
            const forecastElement = document.getElementById('forecastChart');
            if (forecastElement) {
                window.forecastChart = new ApexCharts(forecastElement, {
                    series: [{ name: 'Predicted Dust', data: [30, 40, 35, 50, 49, 60, 70] }],
                    chart: { 
                        type: 'area', 
                        height: 200,
                        background: 'transparent'
                    },
                    xaxis: { 
                        categories: ['Today', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'],
                        labels: { style: { colors: '#9CA3AF' } }
                    },
                    yaxis: {
                        labels: { style: { colors: '#9CA3AF' } }
                    },
                    colors: ['#8B5CF6'],
                    fill: {
                        type: 'gradient',
                        gradient: {
                            shadeIntensity: 1,
                            opacityFrom: 0.7,
                            opacityTo: 0.9,
                            stops: [0, 90, 100]
                        }
                    }
                });
                window.forecastChart.render();
            }

        } catch (error) {
            console.error('Error initializing charts:', error);
        }
    } else {
        console.warn('ApexCharts not loaded. Charts will not be displayed.');
    }
}

function initializeIoTMonitoring() {
    // Simple IoT data updates
    setInterval(async () => {
        try {
            const response = await fetch('/get_iot_data');
            const data = await response.json();
            updateIOTDisplay(data);
        } catch (error) {
            console.error('IoT data error:', error);
        }
    }, 30000);
}

function updateAdditionalData(dustiness) {
    try {
        // Update dust level gauge chart
        if (window.gaugeChart && typeof dustiness === 'number' && !isNaN(dustiness)) {
            window.gaugeChart.updateSeries([dustiness]);
        }
        
        // Update power potential chart (inverse of dustiness)
        if (window.powerChart && typeof dustiness === 'number' && !isNaN(dustiness)) {
            const powerPotential = Math.max(0, 100 - dustiness);
            window.powerChart.updateSeries([powerPotential]);
        }
        
        // Update efficiency score display
        const efficiencyEl = document.getElementById('efficiencyScore');
        if (efficiencyEl && typeof dustiness === 'number' && !isNaN(dustiness)) {
            const efficiency = Math.max(0, 100 - dustiness);
            efficiencyEl.textContent = efficiency.toFixed(1) + '%';
        }
        
        // Update trend chart
        const history = getHistory();
        if (window.trendChart && history && history.length > 0) {
            const dates = history.map(h => h.date).filter(date => date);
            const values = history.map(h => h.value).filter(value => typeof value === 'number' && !isNaN(value));
            if (dates.length > 0 && values.length > 0) {
                window.trendChart.updateOptions({
                    xaxis: { categories: dates },
                    series: [{ name: 'Dust Level', data: values }]
                });
            }
        }

        // Update dustiness chart (dust vs power comparison)
        if (window.dustinessChart && typeof dustiness === 'number' && !isNaN(dustiness)) {
            const powerPotential = Math.max(0, 100 - dustiness);
            window.dustinessChart.updateSeries([
                { name: 'Dust Level', data: [dustiness] },
                { name: 'Power Potential', data: [powerPotential] }
            ]);
        }

        // Update dust type chart with realistic data based on dustiness
        if (window.dustTypeChart && typeof dustiness === 'number' && !isNaN(dustiness)) {
            // Generate realistic dust composition based on dust level
            let sand, pollen, birdDroppings, other;
            
            if (dustiness < 30) {
                // Low dust - mostly pollen and light particles
                sand = Math.floor(Math.random() * 10) + 5;
                pollen = Math.floor(Math.random() * 20) + 30;
                birdDroppings = Math.floor(Math.random() * 5) + 2;
                other = 100 - sand - pollen - birdDroppings;
            } else if (dustiness < 60) {
                // Medium dust - mix of all types
                sand = Math.floor(Math.random() * 20) + 20;
                pollen = Math.floor(Math.random() * 15) + 25;
                birdDroppings = Math.floor(Math.random() * 10) + 8;
                other = 100 - sand - pollen - birdDroppings;
            } else {
                // High dust - mostly sand and heavy particles
                sand = Math.floor(Math.random() * 25) + 40;
                pollen = Math.floor(Math.random() * 10) + 15;
                birdDroppings = Math.floor(Math.random() * 15) + 10;
                other = 100 - sand - pollen - birdDroppings;
            }
            
            window.dustTypeChart.updateSeries([sand, pollen, birdDroppings, other]);
        }

        // Update forecast chart with realistic predictions
        if (window.forecastChart && typeof dustiness === 'number' && !isNaN(dustiness)) {
            const baseDust = dustiness;
            const forecast = [];
            
            for (let i = 0; i < 7; i++) {
                // Add some randomness to the forecast
                const change = (Math.random() - 0.5) * 10; // -5 to +5
                const newDust = Math.max(0, Math.min(100, baseDust + change + (i * 2)));
                forecast.push(Math.round(newDust));
            }
            
            window.forecastChart.updateSeries([{ name: 'Predicted Dust', data: forecast }]);
        }
        
        // Update summary dashboard
        updateSummaryDashboard(dustiness);
        
        // Load additional data
        loadAnalytics();
        loadWeatherData();
        loadEnvironmentalData();
        loadFinancialData();
        
        // Update environmental score bar
        const envScore = document.getElementById('envScore');
        const envScoreText = document.getElementById('envScoreText');
        if (envScore && envScoreText && typeof dustiness === 'number' && !isNaN(dustiness)) {
            const environmentalScore = Math.max(20, 100 - dustiness + 20);
            envScore.style.width = environmentalScore + '%';
            envScoreText.textContent = environmentalScore + '%';
        }

        // Update advanced charts
        updateAdvancedCharts(dustiness);
        
    } catch (error) {
        console.error('Error updating charts:', error);
    }
}

function updateAdvancedCharts(dustiness) {
    try {
        if (typeof dustiness !== 'number' || isNaN(dustiness)) return;

        // Update dust vs clean comparison chart
        if (window.dustVsCleanChart) {
            window.dustVsCleanChart.updateSeries([
                { name: 'Dust Level', data: [dustiness] },
                { name: 'Clean Level', data: [100 - dustiness] }
            ]);
        }

        // Update dust loading trend chart
        if (window.dustLoadingChart) {
            const history = getHistory();
            if (history.length > 0) {
                const dates = history.map(h => h.date).slice(-10);
                const values = history.map(h => h.value).slice(-10);
                window.dustLoadingChart.updateOptions({
                    xaxis: { categories: dates },
                    series: [{ name: 'Dust Loading', data: values }]
                });
            }
        }

        // Update efficiency over time chart
        if (window.efficiencyChart) {
            const history = getHistory();
            if (history.length > 0) {
                const dates = history.map(h => h.date).slice(-10);
                const efficiency = history.map(h => 100 - h.value).slice(-10);
                window.efficiencyChart.updateOptions({
                    xaxis: { categories: dates },
                    series: [{ name: 'Efficiency', data: efficiency }]
                });
            }
        }

        // Update severity distribution chart
        if (window.severityChart) {
            const history = getHistory();
            const low = history.filter(h => h.value <= 20).length;
            const medium = history.filter(h => h.value > 20 && h.value <= 50).length;
            const high = history.filter(h => h.value > 50 && h.value <= 80).length;
            const critical = history.filter(h => h.value > 80).length;
            window.severityChart.updateSeries([low, medium, high, critical]);
        }

        // Update real-time monitoring chart
        if (window.realtimeChart) {
            const now = new Date().toLocaleTimeString();
            const currentData = window.realtimeChart.w.config.series[0].data || [];
            const categories = window.realtimeChart.w.config.xaxis.categories || [];
            
            if (currentData.length > 20) currentData.shift();
            if (categories.length > 20) categories.shift();
            
            currentData.push(dustiness);
            categories.push(now);
            
            window.realtimeChart.updateOptions({
                xaxis: { categories: categories },
                series: [{ name: 'Dust Level', data: currentData }]
            });
        }

        // Update alert threshold analysis
        if (window.alertChart) {
            const alertLevels = [
                dustiness < 20 ? dustiness : 0,
                dustiness >= 20 && dustiness < 40 ? dustiness : 0,
                dustiness >= 40 && dustiness < 60 ? dustiness : 0,
                dustiness >= 60 && dustiness < 80 ? dustiness : 0,
                dustiness >= 80 ? dustiness : 0
            ];
            window.alertChart.updateSeries([{ name: 'Dust Level', data: alertLevels }]);
        }

        console.log('Advanced charts updated successfully');
    } catch (error) {
        console.error('Error updating advanced charts:', error);
    }
}

function updateSummaryDashboard(dustiness) {
    try {
        // Update summary power potential
        const summaryPower = document.getElementById('summaryPower');
        if (summaryPower && typeof dustiness === 'number' && !isNaN(dustiness)) {
            const powerPotential = Math.max(0, 100 - dustiness);
            summaryPower.textContent = powerPotential.toFixed(1) + '%';
            
            // Update power bar
            const powerBar = document.getElementById('powerBar');
            if (powerBar) {
                powerBar.style.width = powerPotential + '%';
            }
        }
        
        // Update summary dustiness
        const summaryDust = document.getElementById('summaryDust');
        if (summaryDust && typeof dustiness === 'number' && !isNaN(dustiness)) {
            summaryDust.textContent = dustiness.toFixed(1) + '%';
            
            // Update dust bar
            const dustBar = document.getElementById('dustBar');
            if (dustBar) {
                dustBar.style.width = dustiness + '%';
            }
        }
        
        // Update next cleaning recommendation
        const summaryNextClean = document.getElementById('summaryNextClean');
        if (summaryNextClean && typeof dustiness === 'number' && !isNaN(dustiness)) {
            let nextClean = 'Monitor';
            if (dustiness > 60) {
                nextClean = 'Clean Now';
            } else if (dustiness > 40) {
                nextClean = 'Clean Soon';
            } else if (dustiness > 20) {
                nextClean = 'Monitor';
            } else {
                nextClean = 'Optimal';
            }
            summaryNextClean.textContent = nextClean;
        }
        
    } catch (error) {
        console.error('Error updating summary dashboard:', error);
    }
}

function updateIOTDisplay(data) {
    try {
        if (!data) {
            console.warn('No IoT data received');
            return;
        }
        
        const panelTemp = document.getElementById('panelTemp');
        const dustSensor = document.getElementById('dustSensor');
        const powerOutput = document.getElementById('powerOutput');
        
        if (panelTemp && data.panel_temperature !== undefined) {
            panelTemp.textContent = data.panel_temperature + '°C';
        }
        if (dustSensor && data.dust_sensor !== undefined) {
            dustSensor.textContent = data.dust_sensor + ' mg/m³';
        }
        if (powerOutput && data.power_output !== undefined) {
            powerOutput.textContent = data.power_output + ' kW';
        }
    } catch (error) {
        console.error('Error updating IoT display:', error);
    }
}

function addToHistory(result) {
    try {
        if (!result || typeof result.dustiness === 'undefined') {
            console.warn('Invalid result for history:', result);
            return;
        }
        
        const history = getHistory();
        const newEntry = {
            date: new Date().toISOString().split('T')[0],
            value: result.dustiness,
            power: 100 - result.dustiness
        };
        
        history.push(newEntry);
        
        // Keep only last 20 entries
        if (history.length > 20) {
            history.splice(0, history.length - 20);
        }
        
        try {
            localStorage.setItem('analysisHistory', JSON.stringify(history));
            analysisHistory = history;
        } catch (error) {
            console.error('Error saving to localStorage:', error);
            analysisHistory = history; // Still update the in-memory version
        }
    } catch (error) {
        console.error('Error adding to history:', error);
    }
}

function getHistory() {
    return analysisHistory;
}

// Additional functions referenced in HTML
function loadAnalytics() {
    fetch('/get_analytics', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ history: getHistory() })
    })
    .then(response => response.json())
    .then(data => {
        document.getElementById('totalAnalyses').textContent = data.total_analyses;
        document.getElementById('avgDustiness').textContent = data.avg_dustiness + '%';
        document.getElementById('efficiencyLoss').textContent = data.efficiency_loss + '%';
        document.getElementById('cleaningFreq').textContent = data.cleaning_frequency;
    })
    .catch(error => console.error('Error loading analytics:', error));
}

function loadWeatherData() {
    fetch('/get_weather_data')
    .then(response => response.json())
    .then(data => {
        document.getElementById('temperature').textContent = data.temperature + '°C';
        document.getElementById('humidity').textContent = data.humidity + '%';
        document.getElementById('windSpeed').textContent = data.wind_speed + ' km/h';
        document.getElementById('solarRadiation').textContent = data.solar_radiation + ' W/m²';
        document.getElementById('condition').textContent = data.condition;
    })
    .catch(error => console.error('Error loading weather data:', error));
}

function loadEnvironmentalData() {
    fetch('/get_environmental_data', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ history: getHistory() })
    })
    .then(response => response.json())
    .then(data => {
        document.getElementById('carbonSaved').textContent = data.carbon_saved + ' kg';
        document.getElementById('energySaved').textContent = data.energy_saved + ' kWh';
        document.getElementById('moneySaved').textContent = '$' + data.money_saved;
        
        // Update environmental score
        const envScore = document.getElementById('envScore');
        const envScoreText = document.getElementById('envScoreText');
        if (envScore && envScoreText) {
            envScore.style.width = data.environmental_score + '%';
            envScoreText.textContent = data.environmental_score + '%';
        }
    })
    .catch(error => console.error('Error loading environmental data:', error));
}

function loadFinancialData() {
    fetch('/get_financial_data', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ history: getHistory() })
    })
    .then(response => response.json())
    .then(data => {
        document.getElementById('annualSavings').textContent = '$' + data.annual_savings;
        document.getElementById('roi').textContent = data.roi + '%';
        document.getElementById('paybackPeriod').textContent = data.payback_period;
        document.getElementById('cleaningCost').textContent = '$' + data.cleaning_cost;
        document.getElementById('equipmentCost').textContent = '$' + data.equipment_cost;
        document.getElementById('laborCost').textContent = '$' + data.labor_cost;
        document.getElementById('totalCost').textContent = '$' + data.total_cost;
    })
    .catch(error => console.error('Error loading financial data:', error));
}

function exportReport() {
    fetch('/export_report', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ history: getHistory() })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            alert('Report exported successfully!');
        } else {
            alert('Error exporting report: ' + data.error);
        }
    })
    .catch(error => {
        console.error('Error exporting report:', error);
        alert('Error exporting report');
    });
}

function loadPredictions() {
    fetch('/get_predictions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ history: getHistory() })
    })
    .then(response => response.json())
    .then(data => {
        console.log('Predictions loaded:', data);
        // Update prediction display
        const predictionText = document.getElementById('recommendationText');
        if (predictionText && data.predictions && data.predictions.length > 0) {
            const latest = data.predictions[0];
            predictionText.textContent = `Next cleaning recommended: ${latest.recommendation} (${latest.date})`;
        }
    })
    .catch(error => console.error('Error loading predictions:', error));
}

function fetchCleaningSchedule() {
    fetch('/generate_schedule', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        }
    })
    .then(response => response.json())
    .then(data => {
        const scheduleText = document.getElementById('scheduleText');
        if (scheduleText) {
            scheduleText.textContent = data.schedule;
        }
    })
    .catch(error => console.error('Error fetching schedule:', error));
}

function resetHistory() {
    if (confirm('Are you sure you want to reset all analysis history?')) {
        analysisHistory = [];
        localStorage.removeItem('analysisHistory');
        alert('History reset successfully!');
        location.reload();
    }
}

// Theme toggle function
function toggleTheme() {
    const html = document.documentElement;
    const currentTheme = html.className;
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    html.className = newTheme;
    localStorage.setItem('theme', newTheme);
}

// Sidebar toggle function
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
        sidebar.classList.toggle('-translate-x-full');
    }
}

function initializeAdvancedCharts() {
    if (typeof ApexCharts === 'undefined') return;
    
    try {
        // Dust vs Clean Comparison Chart
        const dustVsCleanElement = document.getElementById('dustVsCleanChart');
        if (dustVsCleanElement) {
            window.dustVsCleanChart = new ApexCharts(dustVsCleanElement, {
                series: [
                    { name: 'Dust Level', data: [0] },
                    { name: 'Clean Level', data: [100] }
                ],
                chart: { 
                    type: 'bar', 
                    height: 250,
                    background: 'transparent',
                    stacked: false
                },
                xaxis: { 
                    categories: ['Current Status'],
                    labels: { style: { colors: '#9CA3AF' } }
                },
                yaxis: {
                    labels: { style: { colors: '#9CA3AF' } }
                },
                colors: ['#EF4444', '#10B981'],
                grid: {
                    borderColor: '#374151'
                },
                legend: {
                    labels: { colors: '#9CA3AF' }
                }
            });
            window.dustVsCleanChart.render();
        }

        // Dust Loading Trend Chart
        const dustLoadingElement = document.getElementById('dustLoadingChart');
        if (dustLoadingElement) {
            window.dustLoadingChart = new ApexCharts(dustLoadingElement, {
                series: [{ name: 'Dust Loading', data: [] }],
                chart: { 
                    type: 'line', 
                    height: 250,
                    background: 'transparent'
                },
                xaxis: { 
                    categories: [],
                    labels: { style: { colors: '#9CA3AF' } }
                },
                yaxis: {
                    labels: { style: { colors: '#9CA3AF' } }
                },
                colors: ['#F59E0B'],
                grid: {
                    borderColor: '#374151'
                },
                stroke: {
                    curve: 'smooth',
                    width: 3
                }
            });
            window.dustLoadingChart.render();
        }

        // Efficiency Over Time Chart
        const efficiencyElement = document.getElementById('efficiencyChart');
        if (efficiencyElement) {
            window.efficiencyChart = new ApexCharts(efficiencyElement, {
                series: [{ name: 'Efficiency', data: [] }],
                chart: { 
                    type: 'area', 
                    height: 200,
                    background: 'transparent'
                },
                xaxis: { 
                    categories: [],
                    labels: { style: { colors: '#9CA3AF' } }
                },
                yaxis: {
                    labels: { style: { colors: '#9CA3AF' } }
                },
                colors: ['#10B981'],
                fill: {
                    type: 'gradient',
                    gradient: {
                        shadeIntensity: 1,
                        opacityFrom: 0.7,
                        opacityTo: 0.9,
                        stops: [0, 90, 100]
                    }
                }
            });
            window.efficiencyChart.render();
        }

        // Cleaning Schedule Impact Chart
        const cleaningImpactElement = document.getElementById('cleaningImpactChart');
        if (cleaningImpactElement) {
            window.cleaningImpactChart = new ApexCharts(cleaningImpactElement, {
                series: [
                    { name: 'Before Cleaning', data: [80, 75, 85, 70] },
                    { name: 'After Cleaning', data: [20, 15, 25, 10] }
                ],
                chart: { 
                    type: 'bar', 
                    height: 200,
                    background: 'transparent',
                    stacked: false
                },
                xaxis: { 
                    categories: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
                    labels: { style: { colors: '#9CA3AF' } }
                },
                yaxis: {
                    labels: { style: { colors: '#9CA3AF' } }
                },
                colors: ['#EF4444', '#10B981'],
                grid: {
                    borderColor: '#374151'
                },
                legend: {
                    labels: { colors: '#9CA3AF' }
                }
            });
            window.cleaningImpactChart.render();
        }

        // Dust Severity Distribution Chart
        const severityElement = document.getElementById('severityChart');
        if (severityElement) {
            window.severityChart = new ApexCharts(severityElement, {
                series: [44, 55, 13, 33],
                chart: { 
                    type: 'donut', 
                    height: 200,
                    background: 'transparent'
                },
                labels: ['Low (0-20%)', 'Medium (21-50%)', 'High (51-80%)', 'Critical (81-100%)'],
                colors: ['#10B981', '#F59E0B', '#F97316', '#EF4444'],
                legend: {
                    labels: { colors: '#9CA3AF' }
                },
                plotOptions: {
                    pie: {
                        donut: {
                            size: '60%'
                        }
                    }
                }
            });
            window.severityChart.render();
        }

        // Real-time Dust Monitoring Chart
        const realtimeElement = document.getElementById('realtimeChart');
        if (realtimeElement) {
            window.realtimeChart = new ApexCharts(realtimeElement, {
                series: [{ name: 'Dust Level', data: [] }],
                chart: { 
                    type: 'line', 
                    height: 250,
                    background: 'transparent',
                    animations: {
                        enabled: true,
                        easing: 'linear',
                        dynamicAnimation: {
                            speed: 1000
                        }
                    }
                },
                xaxis: { 
                    categories: [],
                    labels: { style: { colors: '#9CA3AF' } }
                },
                yaxis: {
                    labels: { style: { colors: '#9CA3AF' } }
                },
                colors: ['#60A5FA'],
                grid: {
                    borderColor: '#374151'
                },
                stroke: {
                    curve: 'smooth',
                    width: 2
                }
            });
            window.realtimeChart.render();
        }

        // Alert Threshold Analysis Chart
        const alertElement = document.getElementById('alertChart');
        if (alertElement) {
            window.alertChart = new ApexCharts(alertElement, {
                series: [{ name: 'Dust Level', data: [30, 45, 60, 75, 90] }],
                chart: { 
                    type: 'bar', 
                    height: 250,
                    background: 'transparent'
                },
                xaxis: { 
                    categories: ['Safe', 'Warning', 'Alert', 'Critical', 'Emergency'],
                    labels: { style: { colors: '#9CA3AF' } }
                },
                yaxis: {
                    labels: { style: { colors: '#9CA3AF' } }
                },
                colors: ['#10B981', '#F59E0B', '#F97316', '#EF4444', '#DC2626'],
                grid: {
                    borderColor: '#374151'
                }
            });
            window.alertChart.render();
        }

        // Weather Impact Chart
        const weatherImpactElement = document.getElementById('weatherImpactChart');
        if (weatherImpactElement) {
            window.weatherImpactChart = new ApexCharts(weatherImpactElement, {
                series: [
                    { name: 'Dust Accumulation', data: [20, 35, 45, 60, 40, 25] },
                    { name: 'Wind Speed', data: [5, 15, 25, 10, 20, 8] },
                    { name: 'Humidity', data: [30, 45, 60, 75, 55, 40] }
                ],
                chart: { 
                    type: 'line', 
                    height: 300,
                    background: 'transparent'
                },
                xaxis: { 
                    categories: ['Sunny', 'Cloudy', 'Rainy', 'Windy', 'Stormy', 'Clear'],
                    labels: { style: { colors: '#9CA3AF' } }
                },
                yaxis: {
                    labels: { style: { colors: '#9CA3AF' } }
                },
                colors: ['#EF4444', '#60A5FA', '#8B5CF6'],
                grid: {
                    borderColor: '#374151'
                },
                legend: {
                    labels: { colors: '#9CA3AF' }
                },
                stroke: {
                    curve: 'smooth',
                    width: 3
                }
            });
            window.weatherImpactChart.render();
        }

        console.log('Advanced charts initialized successfully');
    } catch (error) {
        console.error('Error initializing advanced charts:', error);
    }
}

function refreshAllCharts() {
    try {
        // Update all charts with current data
        const history = getHistory();
        const currentDust = history.length > 0 ? history[history.length - 1].value : 50;
        
        // Update dust vs clean chart
        if (window.dustVsCleanChart) {
            window.dustVsCleanChart.updateSeries([
                { name: 'Dust Level', data: [currentDust] },
                { name: 'Clean Level', data: [100 - currentDust] }
            ]);
        }

        // Update dust loading trend
        if (window.dustLoadingChart && history.length > 0) {
            const dates = history.map(h => h.date).slice(-10);
            const values = history.map(h => h.value).slice(-10);
            window.dustLoadingChart.updateOptions({
                xaxis: { categories: dates },
                series: [{ name: 'Dust Loading', data: values }]
            });
        }

        // Update efficiency chart
        if (window.efficiencyChart && history.length > 0) {
            const dates = history.map(h => h.date).slice(-10);
            const efficiency = history.map(h => 100 - h.value).slice(-10);
            window.efficiencyChart.updateOptions({
                xaxis: { categories: dates },
                series: [{ name: 'Efficiency', data: efficiency }]
            });
        }

        // Update severity distribution
        if (window.severityChart) {
            const low = history.filter(h => h.value <= 20).length;
            const medium = history.filter(h => h.value > 20 && h.value <= 50).length;
            const high = history.filter(h => h.value > 50 && h.value <= 80).length;
            const critical = history.filter(h => h.value > 80).length;
            window.severityChart.updateSeries([low, medium, high, critical]);
        }

        // Update real-time chart with current data
        if (window.realtimeChart) {
            const now = new Date().toLocaleTimeString();
            const currentData = window.realtimeChart.w.config.series[0].data;
            if (currentData.length > 20) currentData.shift();
            currentData.push(currentDust);
            
            const categories = window.realtimeChart.w.config.xaxis.categories;
            if (categories.length > 20) categories.shift();
            categories.push(now);
            
            window.realtimeChart.updateOptions({
                xaxis: { categories: categories },
                series: [{ name: 'Dust Level', data: currentData }]
            });
        }

        console.log('All charts refreshed successfully');
    } catch (error) {
        console.error('Error refreshing charts:', error);
    }
}

function exportChartData() {
    try {
        const history = getHistory();
        if (history.length === 0) {
            alert('No data to export');
            return;
        }

        const csvContent = [
            ['Date', 'Dust Level', 'Power Potential', 'Efficiency'],
            ...history.map(h => [
                h.date,
                h.value + '%',
                (100 - h.value) + '%',
                (100 - h.value) + '%'
            ])
        ].map(row => row.join(',')).join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `solar_panel_analysis_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);

        console.log('Chart data exported successfully');
    } catch (error) {
        console.error('Error exporting chart data:', error);
        alert('Error exporting data');
    }
}

function generateReport() {
    try {
        const history = getHistory();
        if (history.length === 0) {
            alert('No data available for report generation');
            return;
        }

        const latest = history[history.length - 1];
        const avgDust = history.reduce((sum, h) => sum + h.value, 0) / history.length;
        
        const report = `
Solar Panel Dust Analysis Report
Generated: ${new Date().toLocaleString()}

SUMMARY:
- Total Analyses: ${history.length}
- Current Dust Level: ${latest.value}%
- Average Dust Level: ${avgDust.toFixed(1)}%
- Power Potential: ${100 - latest.value}%
- Efficiency: ${100 - latest.value}%

RECOMMENDATIONS:
${latest.value < 20 ? '✅ Panel is clean - no action needed' : 
  latest.value < 40 ? '⚠️ Monitor closely - cleaning may be needed soon' :
  latest.value < 60 ? '🔧 Schedule cleaning within 3-5 days' :
  '🚨 Immediate cleaning required'}

DETAILED HISTORY:
${history.map(h => `${h.date}: ${h.value}% dust`).join('\n')}
        `;

        const blob = new Blob([report], { type: 'text/plain' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `solar_panel_report_${new Date().toISOString().split('T')[0]}.txt`;
        a.click();
        window.URL.revokeObjectURL(url);

        console.log('Report generated successfully');
    } catch (error) {
        console.error('Error generating report:', error);
        alert('Error generating report');
    }
} 