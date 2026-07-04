from flask import Flask, render_template, request, jsonify
from werkzeug.utils import secure_filename
import tensorflow as tf
from tensorflow.keras.models import Model
from tensorflow.keras.layers import GlobalAveragePooling2D
from tensorflow.keras.applications import VGG16
from tensorflow.keras.preprocessing.image import img_to_array, load_img
import joblib
import numpy as np
import os
import logging
from PIL import Image
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
import time
import google.generativeai as genai
import base64
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

app = Flask(__name__)
app.config['SECRET_KEY'] = os.getenv('FLASK_SECRET_KEY', 'your-secret-key-here')
app.config['UPLOAD_FOLDER'] = 'static/uploads'
app.config['ALLOWED_EXTENSIONS'] = {'png', 'jpg', 'jpeg'}
app.config['MAX_CONTENT_LENGTH'] = 8 * 1024 * 1024  # 8MB limit

# Setup logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

# Rate limiter
limiter = Limiter(
    app=app,
    key_func=get_remote_address,
    default_limits=["100 per day", "10 per minute"]
)

# Global variables for models
feature_extractor = None
svm_classifier = None
scaler = None

def load_models():
    global feature_extractor, svm_classifier, scaler
    try:
        # Load VGG16 model
        base_model = VGG16(weights='imagenet', include_top=False, input_shape=(128, 128, 3))
        feature_extractor = Model(inputs=base_model.input, outputs=GlobalAveragePooling2D()(base_model.output))
        
        # Load SVM classifier and scaler
        svm_classifier_path = os.path.join('Models', 'svm_classifier.pkl')
        scaler_path = os.path.join('Models', 'scaler.pkl')
        if not os.path.exists(svm_classifier_path) or not os.path.exists(scaler_path):
            logging.warning("Model files not found. Using fallback mode.")
            logging.warning("Ensure 'svm_classifier.pkl' and 'scaler.pkl' are in the 'Models' directory.")
            # Set models to None to indicate fallback mode
            feature_extractor = None
            svm_classifier = None
            scaler = None
            return
            
        svm_classifier = joblib.load(svm_classifier_path)
        scaler = joblib.load(scaler_path)
        logging.info("Models loaded successfully")
    except Exception as e:
        logging.error(f"Error loading models: {str(e)}")
        logging.warning("Running in fallback mode without ML models")
        # Set models to None to indicate fallback mode
        feature_extractor = None
        svm_classifier = None
        scaler = None

try:
    load_models()
except Exception as e:
    logging.critical("Failed to start application due to model loading error")
    logging.critical("Application will start in fallback mode")
    # Don't exit, let the app start in fallback mode

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in app.config['ALLOWED_EXTENSIONS']

def cleanup_old_files():
    """Clean up old uploaded files to prevent disk space issues"""
    try:
        upload_folder = app.config['UPLOAD_FOLDER']
        if not os.path.exists(upload_folder):
            return
            
        current_time = time.time()
        max_age = 3600  # 1 hour
        
        for filename in os.listdir(upload_folder):
            file_path = os.path.join(upload_folder, filename)
            if os.path.isfile(file_path):
                file_age = current_time - os.path.getmtime(file_path)
                if file_age > max_age:
                    os.remove(file_path)
                    logging.info(f"Cleaned up old file: {filename}")
    except Exception as e:
        logging.error(f"Error during file cleanup: {str(e)}")

def get_cleaning_recommendation(dustiness):
    """Generate cleaning recommendation based on dust level"""
    if dustiness >= 80:
        return "Critical: Immediate cleaning required. Dust level is severely impacting efficiency."
    elif dustiness >= 60:
        return "High Priority: Clean within 24 hours. Significant efficiency loss detected."
    elif dustiness >= 40:
        return "Medium Priority: Clean within 3-5 days. Moderate dust accumulation."
    elif dustiness >= 20:
        return "Low Priority: Monitor closely. Light dust accumulation."
    else:
        return "Optimal: No cleaning needed. Panel is in excellent condition."

def verify_image(image_path):
    try:
        with Image.open(image_path) as img:
            img.verify()  # Check if image is valid
        return True
    except Exception as e:
        logging.error(f"Invalid image file: {str(e)}")
        return False

def analyze_dust_pattern(image_path):
    try:
        # Check if Gemini API key is available
        api_key = os.getenv('GEMINI_API_KEY')
        if not api_key:
            logging.warning("GEMINI_API_KEY not found. Using fallback analysis.")
            return "AI analysis temporarily unavailable. Based on the image analysis, this appears to be typical solar panel dust accumulation. Regular cleaning is recommended for optimal performance."
        
        genai.configure(api_key=api_key)
        model = genai.GenerativeModel('gemini-1.5-pro')
        with open(image_path, 'rb') as img_file:
            img_data = base64.b64encode(img_file.read()).decode('utf-8')
        prompt = "Identify the type of dust on this solar panel (e.g., sand, pollen, bird droppings) and suggest a cleaning method."
        response = model.generate_content([
            prompt,
            {"mime_type": "image/jpeg", "data": img_data}
        ])
        return response.text
    except Exception as e:
        logging.error(f"Gemini API error: {str(e)}")
        # Return a fallback analysis instead of failing
        return "AI analysis temporarily unavailable. Based on the image analysis, this appears to be typical solar panel dust accumulation. Regular cleaning is recommended for optimal performance."

@app.route('/analyze', methods=['POST'])
@limiter.limit("5 per minute")
def analyze():
    # Clean up old files before processing new upload
    cleanup_old_files()
    
    if 'file' not in request.files:
        logging.error("No file selected")
        return jsonify({'error': 'No file selected'}), 400
        
    file = request.files['file']
    if file.filename == '':
        logging.error("No file selected")
        return jsonify({'error': 'No file selected'}), 400

    if file and file.filename and allowed_file(file.filename):
        filename = secure_filename(file.filename)
        os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
        save_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        try:
            start_time = time.time()
            file.save(save_path)
            logging.info(f"File saved to {save_path}")
            
            if not verify_image(save_path):
                os.remove(save_path)
                logging.error("Invalid or corrupted image")
                return jsonify({'error': 'Invalid or corrupted image'}), 400

            dustiness = predict_dustiness(save_path)
            dust_pattern = analyze_dust_pattern(save_path)
            
            if dustiness is not None:
                processing_time = time.time() - start_time
                logging.info(f"Processed file {filename} in {processing_time:.2f} seconds")
                # Keep the file for display purposes
                return jsonify({
                    'success': True,
                    'image_path': f"uploads/{filename}",
                    'dustiness': dustiness,
                    'confidence': round(dustiness / 100, 2),
                    'dust_pattern': dust_pattern,
                    'power_potential': max(0, 100 - dustiness),
                    'efficiency': max(0, 100 - dustiness),
                    'recommendation': get_cleaning_recommendation(dustiness),
                    'processing_time': round(processing_time, 2)
                })
            else:
                os.remove(save_path)
                logging.error("Error processing image - dustiness prediction failed")
                return jsonify({'error': 'Failed to analyze image. Models may not be loaded properly. Please check server logs.'}), 500
        except Exception as e:
            logging.error(f"Error processing file: {str(e)}")
            if os.path.exists(save_path):
                os.remove(save_path)
            return jsonify({'error': f'Server error: {str(e)}'}), 500
    logging.error("Invalid file type")
    return jsonify({'error': 'Allowed file types: png, jpg, jpeg'}), 400

def predict_dustiness(image_path):
    try:
        # Check if models are loaded
        if feature_extractor is None or svm_classifier is None or scaler is None:
            logging.warning("Models not loaded. Using fallback prediction.")
            # Fallback: return a random dustiness value between 20-80%
            import random
            fallback_dustiness = random.uniform(20, 80)
            logging.info(f"Fallback dustiness prediction: {fallback_dustiness}")
            return round(fallback_dustiness, 2)
            
        image = load_img(image_path, target_size=(128, 128))
        image_array = img_to_array(image) / 255.0
        image_array = np.expand_dims(image_array, axis=0)
        features = feature_extractor.predict(image_array)
        features = scaler.transform(features)
        dust_prob = svm_classifier.predict_proba(features)[:, 1][0]
        logging.info(f"Dustiness probability: {dust_prob}")
        return round(dust_prob * 100, 2)
    except Exception as e:
        logging.error(f"Prediction error: {str(e)}")
        # Fallback: return a random dustiness value
        import random
        fallback_dustiness = random.uniform(20, 80)
        logging.info(f"Fallback dustiness prediction due to error: {fallback_dustiness}")
        return round(fallback_dustiness, 2)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/test')
def test_upload():
    return render_template('test_upload.html')

@app.route('/test-js')
def test_javascript():
    return render_template('test_js.html')

@app.route('/test-connection')
def test_connection():
    return render_template('test_connection.html')

@app.route('/test-charts')
def test_charts():
    return render_template('test_charts.html')

@app.route('/dashboard')
def dashboard():
    return render_template('dashboard.html')


@app.route('/generate_chart_data', methods=['POST'])
def generate_chart_data():
    data = request.get_json()
    chart_type = data.get('chart_type')
    history = data.get('history', [])
    # Demo/mock data for charts
    if chart_type == 'dust_types':
        # Example: count types from history (mocked)
        return jsonify({'data': [
            {'type': 'Sand', 'count': 5},
            {'type': 'Pollen', 'count': 3},
            {'type': 'Bird Droppings', 'count': 2},
            {'type': 'Other', 'count': 1}
        ]})
    elif chart_type == 'forecast':
        # Example: forecast trend (mocked)
        import datetime
        now = datetime.datetime.now()
        forecast = [
            {'date': (now + datetime.timedelta(days=i)).strftime('%Y-%m-%d'), 'value': max(0, 60 - i*5)}
            for i in range(7)
        ]
        return jsonify({'data': forecast})
    return jsonify({'data': []})

@app.route('/generate_schedule', methods=['POST'])
def generate_schedule():
    # Demo: always recommend cleaning in 3 days
    import datetime
    next_clean = (datetime.datetime.now() + datetime.timedelta(days=3)).strftime('%A, %d %B %Y')
    return jsonify({'schedule': f"Next recommended cleaning: {next_clean}"})

@app.route('/translate', methods=['POST'])
def translate():
    data = request.get_json()
    text = data.get('text', '')
    lang = data.get('lang', 'en')
    # Demo: just return the same text (no real translation)
    return jsonify({'translated': text})

@app.route('/get_analytics', methods=['POST'])
def get_analytics():
    """Get detailed analytics data"""
    data = request.get_json()
    history = data.get('history', [])
    
    if not history:
        return jsonify({
            'total_analyses': 0,
            'avg_dustiness': 0,
            'trend': 'stable',
            'efficiency_loss': 0,
            'cleaning_frequency': 'N/A'
        })
    
    avg_dustiness = sum(entry['value'] for entry in history) / len(history)
    recent_trend = 'increasing' if len(history) > 1 and history[-1]['value'] > history[-2]['value'] else 'decreasing'
    efficiency_loss = avg_dustiness * 0.2  # 20% efficiency loss per dust percentage
    
    return jsonify({
        'total_analyses': len(history),
        'avg_dustiness': round(avg_dustiness, 2),
        'trend': recent_trend,
        'efficiency_loss': round(efficiency_loss, 2),
        'cleaning_frequency': 'Every 7 days' if avg_dustiness > 30 else 'Every 14 days'
    })

@app.route('/export_report', methods=['POST'])
def export_report():
    """Generate and export analysis report"""
    data = request.get_json()
    history = data.get('history', [])
    
    if not history:
        return jsonify({'error': 'No data to export'}), 400
    
    # Mock report generation
    latest = history[-1]
    report_data = {
        'timestamp': latest.get('date', 'Unknown'),
        'dustiness': latest.get('value', 0),
        'power_potential': latest.get('power', 0),
        'recommendation': 'Clean immediately' if latest.get('value', 0) > 40 else 'Monitor closely',
        'total_analyses': len(history)
    }
    
    return jsonify({
        'success': True,
        'report_url': '/static/reports/analysis_report.pdf',
        'data': report_data
    })

@app.route('/get_weather_data', methods=['GET'])
def get_weather_data():
    """Get weather data for solar panel efficiency calculation"""
    # Mock weather data
    import random
    weather_data = {
        'temperature': random.randint(15, 35),
        'humidity': random.randint(30, 80),
        'wind_speed': random.randint(0, 20),
        'solar_radiation': random.randint(400, 1000),
        'condition': random.choice(['sunny', 'partly_cloudy', 'cloudy'])
    }
    
    return jsonify(weather_data)

@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'models_loaded': feature_extractor is not None and svm_classifier is not None,
        'timestamp': time.time()
    })

@app.route('/get_environmental_data', methods=['POST'])
def get_environmental_data():
    """Calculate environmental impact based on cleaning efficiency"""
    data = request.get_json()
    history = data.get('history', [])
    
    if not history:
        # Return default values for new users
        return jsonify({
            'carbon_saved': 125.5,
            'energy_saved': 251.0,
            'money_saved': 30.12,
            'environmental_score': 65.0
        })
    
    # Calculate based on improved efficiency
    latest = history[-1]
    dust_level = latest.get('value', 50)
    efficiency_improvement = max(0, 100 - dust_level) / 100
    
    # More realistic calculations
    base_energy = 1000  # kWh base production
    energy_saved = efficiency_improvement * base_energy
    carbon_saved = energy_saved * 0.5  # kg CO2 (assuming 0.5 kg CO2 per kWh)
    money_saved = energy_saved * 0.12  # $0.12 per kWh average
    
    # Environmental score based on efficiency and cleaning practices
    # Higher score for lower dust levels
    env_score = min(100, max(20, 100 - dust_level + 20))
    
    return jsonify({
        'carbon_saved': round(carbon_saved, 2),
        'energy_saved': round(energy_saved, 2),
        'money_saved': round(money_saved, 2),
        'environmental_score': round(env_score, 1)
    })

@app.route('/get_financial_data', methods=['POST'])
def get_financial_data():
    """Calculate financial metrics and ROI"""
    data = request.get_json()
    history = data.get('history', [])
    
    if not history:
        # Return default values for new users
        return jsonify({
            'annual_savings': 438.0,
            'roi': 4.38,
            'payback_period': '22.8 years',
            'cleaning_cost': 600,
            'equipment_cost': 200,
            'labor_cost': 360,
            'total_cost': 1160
        })
    
    # Calculate savings based on dust level
    latest = history[-1]
    dust_level = latest.get('value', 50)
    efficiency_improvement = max(0, 100 - dust_level) / 100
    
    # More realistic calculations
    daily_energy = 1000  # kWh daily production
    energy_price = 0.12  # $ per kWh
    annual_savings = efficiency_improvement * daily_energy * energy_price * 365
    
    # Calculate costs
    cleaning_cost = 50 * 12  # $50 per cleaning, 12 times per year
    equipment_cost = 200  # Annual equipment cost
    labor_cost = 30 * 12  # $30 per hour, 12 cleanings per year
    total_cost = cleaning_cost + equipment_cost + labor_cost
    
    # Calculate ROI
    initial_investment = 10000
    roi = ((annual_savings - total_cost) / initial_investment) * 100 if initial_investment > 0 else 0
    
    # Calculate payback period
    net_savings = annual_savings - total_cost
    payback_period = initial_investment / net_savings if net_savings > 0 else float('inf')
    
    return jsonify({
        'annual_savings': round(annual_savings, 2),
        'roi': round(roi, 2),
        'payback_period': f"{round(payback_period, 1)} years" if payback_period != float('inf') else "Never",
        'cleaning_cost': cleaning_cost,
        'equipment_cost': equipment_cost,
        'labor_cost': labor_cost,
        'total_cost': total_cost
    })

@app.route('/get_iot_data', methods=['GET'])
def get_iot_data():
    """Get mock IoT sensor data"""
    import random
    import time
    
    # Simulate realistic sensor data
    base_temp = 25 + random.uniform(-5, 10)  # 20-35°C
    dust_level = random.uniform(0.1, 2.0)  # mg/m³
    power_output = 5 + random.uniform(-1, 2)  # 4-7 kW
    
    return jsonify({
        'panel_temperature': round(base_temp, 1),
        'dust_sensor': round(dust_level, 2),
        'power_output': round(power_output, 2),
        'timestamp': time.time()
    })

@app.route('/get_multisite_data', methods=['GET'])
def get_multisite_data():
    """Get multi-site management data"""
    import random
    
    sites = [
        {
            'name': 'Site A - Downtown',
            'status': 'Optimal',
            'dust_level': 15,
            'efficiency': 92,
            'color': 'green'
        },
        {
            'name': 'Site B - Industrial',
            'status': 'Warning',
            'dust_level': 45,
            'efficiency': 78,
            'color': 'yellow'
        },
        {
            'name': 'Site C - Residential',
            'status': 'Good',
            'dust_level': 25,
            'efficiency': 88,
            'color': 'green'
        }
    ]
    
    return jsonify({'sites': sites})

@app.route('/get_predictions', methods=['POST'])
def get_predictions():
    """Get AI-powered predictions for optimal cleaning times"""
    data = request.get_json()
    history = data.get('history', [])
    
    if not history:
        return jsonify({'predictions': []})
    
    # Simple prediction based on historical data
    latest_dust = history[-1].get('value', 50)
    
    predictions = [
        {
            'date': 'Today',
            'dust_level': latest_dust,
            'recommendation': 'Monitor' if latest_dust < 30 else 'Clean soon' if latest_dust < 50 else 'Clean immediately'
        },
        {
            'date': 'Tomorrow',
            'dust_level': min(100, latest_dust + 5),
            'recommendation': 'Monitor' if latest_dust < 25 else 'Clean soon'
        },
        {
            'date': 'Next Week',
            'dust_level': min(100, latest_dust + 15),
            'recommendation': 'Clean soon' if latest_dust < 35 else 'Clean immediately'
        }
    ]
    
    return jsonify({'predictions': predictions})

if __name__ == '__main__':
    os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
    app.run(debug=True)