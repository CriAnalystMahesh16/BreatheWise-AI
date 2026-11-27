import { config } from '../config/environment.js';
import { GeocodeResult } from '../types/index.js';
import { globalCache } from './cacheService.js';
import { findClosestCity } from './fallbackData.js';

interface GoogleGeocodeApiResponse {
  results?: Array<{
    formatted_address?: string;
    address_components?: Array<{
      long_name: string;
      short_name: string;
      types: string[];
    }>;
    geometry?: {
      location?: {
        lat: number;
        lng: number;
      };
    };
  }>;
  status?: string;
}

interface NominatimResult {
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    county?: string;
    state_district?: string;
    state?: string;
    postcode?: string;
    country?: string;
  };
}

// 2-digit Postal Circle Prefix lookup for all Indian Postal Zones
const INDIAN_PIN_PREFIX_MAP: Record<string, { city: string; state: string; lat: number; lng: number }> = {
  // Zone 1: Delhi, Haryana, Punjab, Himachal Pradesh, J&K, Chandigarh
  '11': { city: 'New Delhi', state: 'Delhi', lat: 28.6139, lng: 77.2090 },
  '12': { city: 'Gurgaon / Faridabad', state: 'Haryana', lat: 28.4595, lng: 77.0266 },
  '13': { city: 'Karnal / Ambala', state: 'Haryana', lat: 29.6857, lng: 76.9905 },
  '14': { city: 'Ludhiana / Amritsar', state: 'Punjab', lat: 30.9010, lng: 75.8573 },
  '15': { city: 'Bathinda / Firozpur', state: 'Punjab', lat: 30.2110, lng: 74.9455 },
  '16': { city: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  '17': { city: 'Shimla', state: 'Himachal Pradesh', lat: 31.1048, lng: 77.1734 },
  '18': { city: 'Jammu', state: 'Jammu and Kashmir', lat: 32.7266, lng: 74.8570 },
  '19': { city: 'Srinagar', state: 'Jammu and Kashmir', lat: 34.0837, lng: 74.7973 },

  // Zone 2: Uttar Pradesh, Uttarakhand
  '20': { city: 'Noida / Ghaziabad / Aligarh', state: 'Uttar Pradesh', lat: 28.5355, lng: 77.3910 },
  '21': { city: 'Prayagraj (Allahabad)', state: 'Uttar Pradesh', lat: 25.4358, lng: 81.8463 },
  '22': { city: 'Lucknow / Varanasi', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  '23': { city: 'Mirzapur', state: 'Uttar Pradesh', lat: 25.1337, lng: 82.5644 },
  '24': { city: 'Dehradun / Haridwar', state: 'Uttarakhand', lat: 30.3165, lng: 78.0322 },
  '25': { city: 'Meerut / Muzaffarnagar', state: 'Uttar Pradesh', lat: 28.9845, lng: 77.7064 },
  '26': { city: 'Bareilly / Moradabad', state: 'Uttar Pradesh', lat: 28.3670, lng: 79.4304 },
  '27': { city: 'Gorakhpur / Basti', state: 'Uttar Pradesh', lat: 26.7606, lng: 83.3732 },
  '28': { city: 'Agra / Mathura', state: 'Uttar Pradesh', lat: 27.1767, lng: 78.0081 },

  // Zone 3: Rajasthan, Gujarat, Daman & Diu, Dadra & Nagar Haveli
  '30': { city: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  '31': { city: 'Udaipur', state: 'Rajasthan', lat: 24.5854, lng: 73.7125 },
  '32': { city: 'Kota', state: 'Rajasthan', lat: 25.2138, lng: 75.8648 },
  '33': { city: 'Bikaner', state: 'Rajasthan', lat: 28.0229, lng: 73.3119 },
  '34': { city: 'Jodhpur', state: 'Rajasthan', lat: 26.2389, lng: 73.0243 },
  '36': { city: 'Rajkot', state: 'Gujarat', lat: 22.3039, lng: 70.8022 },
  '37': { city: 'Bhuj / Kutch', state: 'Gujarat', lat: 23.2420, lng: 69.6669 },
  '38': { city: 'Ahmedabad / Gandhinagar', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
  '39': { city: 'Surat / Vadodara', state: 'Gujarat', lat: 21.1702, lng: 72.8311 },

  // Zone 4: Maharashtra, Goa, Madhya Pradesh, Chhattisgarh
  '40': { city: 'Mumbai / Thane / Navi Mumbai', state: 'Maharashtra', lat: 19.0760, lng: 72.8777 },
  '41': { city: 'Pune / Pimpri-Chinchwad / Satara / Kolhapur', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  '42': { city: 'Nashik / Jalgaon / Dhule', state: 'Maharashtra', lat: 19.9975, lng: 73.7898 },
  '43': { city: 'Chhatrapati Sambhajinagar (Aurangabad) / Nanded / Latur', state: 'Maharashtra', lat: 19.8762, lng: 75.3433 },
  '44': { city: 'Nagpur / Amravati / Chandrapur', state: 'Maharashtra', lat: 21.1458, lng: 79.0882 },
  '45': { city: 'Indore / Ujjain', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577 },
  '46': { city: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lng: 77.4126 },
  '47': { city: 'Gwalior', state: 'Madhya Pradesh', lat: 26.2183, lng: 78.1828 },
  '48': { city: 'Jabalpur', state: 'Madhya Pradesh', lat: 23.1815, lng: 79.9864 },
  '49': { city: 'Raipur / Bhilai / Bilaspur', state: 'Chhattisgarh', lat: 21.2514, lng: 81.6296 },

  // Zone 5: Andhra Pradesh, Telangana, Karnataka
  '50': { city: 'Hyderabad / Secunderabad / Warangal', state: 'Telangana', lat: 17.3850, lng: 78.4867 },
  '51': { city: 'Tirupati / Kurnool / Kadapa', state: 'Andhra Pradesh', lat: 13.6288, lng: 79.4192 },
  '52': { city: 'Vijayawada / Guntur', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.6480 },
  '53': { city: 'Visakhapatnam / Kakinada', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185 },
  '56': { city: 'Bengaluru (Bangalore)', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  '57': { city: 'Mysuru (Mysore) / Mangaluru', state: 'Karnataka', lat: 12.2958, lng: 76.6394 },
  '58': { city: 'Hubballi-Dharwad / Belagavi', state: 'Karnataka', lat: 15.3647, lng: 75.1240 },
  '59': { city: 'Belagavi (Belgaum)', state: 'Karnataka', lat: 15.8497, lng: 74.4977 },

  // Zone 6: Tamil Nadu, Kerala, Puducherry
  '60': { city: 'Chennai / Kanchipuram', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  '61': { city: 'Thanjavur / Tiruchirappalli', state: 'Tamil Nadu', lat: 10.7870, lng: 79.1378 },
  '62': { city: 'Madurai / Dindigul', state: 'Tamil Nadu', lat: 9.9252, lng: 78.1198 },
  '63': { city: 'Salem / Vellore / Erode', state: 'Tamil Nadu', lat: 11.6643, lng: 78.1460 },
  '64': { city: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lng: 76.9558 },
  '67': { city: 'Kozhikode (Calicut) / Kannur', state: 'Kerala', lat: 11.2588, lng: 75.7804 },
  '68': { city: 'Kochi (Cochin) / Ernakulam / Thrissur', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
  '69': { city: 'Thiruvananthapuram (Trivandrum) / Kollam', state: 'Kerala', lat: 8.5241, lng: 76.9366 },

  // Zone 7: West Bengal, Odisha, North Eastern States
  '70': { city: 'Kolkata (Calcutta) / Howrah', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  '71': { city: 'Asansol / Durgapur', state: 'West Bengal', lat: 23.6889, lng: 86.9661 },
  '72': { city: 'Kharagpur / Haldia', state: 'West Bengal', lat: 22.3460, lng: 87.2319 },
  '73': { city: 'Siliguri / Darjeeling', state: 'West Bengal', lat: 26.7271, lng: 88.3953 },
  '74': { city: 'Barasat / Kalyani', state: 'West Bengal', lat: 22.7212, lng: 88.4798 },
  '75': { city: 'Bhubaneswar / Cuttack / Puri', state: 'Odisha', lat: 20.2961, lng: 85.8245 },
  '76': { city: 'Rourkela / Sambalpur', state: 'Odisha', lat: 22.2604, lng: 84.8536 },
  '78': { city: 'Guwahati / Dibrugarh', state: 'Assam', lat: 26.1445, lng: 91.7362 },
  '79': { city: 'Shillong / Agartala / Imphal / Aizawl', state: 'North East India', lat: 25.5788, lng: 91.8933 },

  // Zone 8: Bihar, Jharkhand
  '80': { city: 'Patna / Gaya', state: 'Bihar', lat: 25.5941, lng: 85.1376 },
  '81': { city: 'Bhagalpur / Munger', state: 'Bihar', lat: 25.2425, lng: 86.9842 },
  '82': { city: 'Dhanbad / Bokaro', state: 'Jharkhand', lat: 23.7957, lng: 86.4304 },
  '83': { city: 'Ranchi / Jamshedpur', state: 'Jharkhand', lat: 23.3441, lng: 85.3096 },
  '84': { city: 'Muzaffarpur / Darbhanga', state: 'Bihar', lat: 26.1209, lng: 85.3647 },
  '85': { city: 'Purnia / Katihar', state: 'Bihar', lat: 25.7771, lng: 87.4753 },
};

// Comprehensive Indian and International Cities Database
const CITY_DATABASE: Record<string, GeocodeResult> = {
  // India - Maharashtra
  'pune': { formattedAddress: 'Pune, Maharashtra, India', city: 'Pune', country: 'India', latitude: 18.5204, longitude: 73.8567, source: 'OFFLINE_GEO_INDEX' },
  'pimpri': { formattedAddress: 'Pimpri-Chinchwad, Pune, Maharashtra, India', city: 'Pimpri-Chinchwad', country: 'India', latitude: 18.6298, longitude: 73.7997, source: 'OFFLINE_GEO_INDEX' },
  'chinchwad': { formattedAddress: 'Chinchwad, Pune, Maharashtra, India', city: 'Chinchwad', country: 'India', latitude: 18.6279, longitude: 73.7831, source: 'OFFLINE_GEO_INDEX' },
  'hinjewadi': { formattedAddress: 'Hinjewadi, Pune, Maharashtra, India', city: 'Hinjewadi', country: 'India', latitude: 18.5913, longitude: 73.7389, source: 'OFFLINE_GEO_INDEX' },
  'kothrud': { formattedAddress: 'Kothrud, Pune, Maharashtra, India', city: 'Kothrud', country: 'India', latitude: 18.5074, longitude: 73.8077, source: 'OFFLINE_GEO_INDEX' },
  'viman nagar': { formattedAddress: 'Viman Nagar, Pune, Maharashtra, India', city: 'Viman Nagar', country: 'India', latitude: 18.5679, longitude: 73.9143, source: 'OFFLINE_GEO_INDEX' },
  'mumbai': { formattedAddress: 'Mumbai, Maharashtra, India', city: 'Mumbai', country: 'India', latitude: 19.0760, longitude: 72.8777, source: 'OFFLINE_GEO_INDEX' },
  'thane': { formattedAddress: 'Thane, Maharashtra, India', city: 'Thane', country: 'India', latitude: 19.2183, longitude: 72.9781, source: 'OFFLINE_GEO_INDEX' },
  'navi mumbai': { formattedAddress: 'Navi Mumbai, Maharashtra, India', city: 'Navi Mumbai', country: 'India', latitude: 19.0330, longitude: 73.0297, source: 'OFFLINE_GEO_INDEX' },
  'nashik': { formattedAddress: 'Nashik, Maharashtra, India', city: 'Nashik', country: 'India', latitude: 19.9975, longitude: 73.7898, source: 'OFFLINE_GEO_INDEX' },
  'nagpur': { formattedAddress: 'Nagpur, Maharashtra, India', city: 'Nagpur', country: 'India', latitude: 21.1458, longitude: 79.0882, source: 'OFFLINE_GEO_INDEX' },
  'aurangabad': { formattedAddress: 'Chhatrapati Sambhajinagar (Aurangabad), Maharashtra, India', city: 'Chhatrapati Sambhajinagar', country: 'India', latitude: 19.8762, longitude: 75.3433, source: 'OFFLINE_GEO_INDEX' },
  'sambhajinagar': { formattedAddress: 'Chhatrapati Sambhajinagar, Maharashtra, India', city: 'Chhatrapati Sambhajinagar', country: 'India', latitude: 19.8762, longitude: 75.3433, source: 'OFFLINE_GEO_INDEX' },
  'kolhapur': { formattedAddress: 'Kolhapur, Maharashtra, India', city: 'Kolhapur', country: 'India', latitude: 16.7050, longitude: 74.2433, source: 'OFFLINE_GEO_INDEX' },
  'solapur': { formattedAddress: 'Solapur, Maharashtra, India', city: 'Solapur', country: 'India', latitude: 17.6599, longitude: 75.9064, source: 'OFFLINE_GEO_INDEX' },
  'satara': { formattedAddress: 'Satara, Maharashtra, India', city: 'Satara', country: 'India', latitude: 17.6805, longitude: 74.0183, source: 'OFFLINE_GEO_INDEX' },
  'sangli': { formattedAddress: 'Sangli, Maharashtra, India', city: 'Sangli', country: 'India', latitude: 16.8524, longitude: 74.5815, source: 'OFFLINE_GEO_INDEX' },
  'amravati': { formattedAddress: 'Amravati, Maharashtra, India', city: 'Amravati', country: 'India', latitude: 20.9320, longitude: 77.7523, source: 'OFFLINE_GEO_INDEX' },
  'nanded': { formattedAddress: 'Nanded, Maharashtra, India', city: 'Nanded', country: 'India', latitude: 19.1383, longitude: 77.3210, source: 'OFFLINE_GEO_INDEX' },
  'latur': { formattedAddress: 'Latur, Maharashtra, India', city: 'Latur', country: 'India', latitude: 18.4088, longitude: 76.5604, source: 'OFFLINE_GEO_INDEX' },
  'dhule': { formattedAddress: 'Dhule, Maharashtra, India', city: 'Dhule', country: 'India', latitude: 20.9042, longitude: 74.7749, source: 'OFFLINE_GEO_INDEX' },
  'jalgaon': { formattedAddress: 'Jalgaon, Maharashtra, India', city: 'Jalgaon', country: 'India', latitude: 21.0077, longitude: 75.5626, source: 'OFFLINE_GEO_INDEX' },
  'ahmednagar': { formattedAddress: 'Ahilyanagar (Ahmednagar), Maharashtra, India', city: 'Ahmednagar', country: 'India', latitude: 19.0952, longitude: 74.7496, source: 'OFFLINE_GEO_INDEX' },

  // India - North & NCR
  'delhi': { formattedAddress: 'New Delhi, Delhi, India', city: 'Delhi', country: 'India', latitude: 28.6139, longitude: 77.2090, source: 'OFFLINE_GEO_INDEX' },
  'new delhi': { formattedAddress: 'New Delhi, Delhi, India', city: 'New Delhi', country: 'India', latitude: 28.6139, longitude: 77.2090, source: 'OFFLINE_GEO_INDEX' },
  'noida': { formattedAddress: 'Noida, Uttar Pradesh, India', city: 'Noida', country: 'India', latitude: 28.5355, longitude: 77.3910, source: 'OFFLINE_GEO_INDEX' },
  'gurgaon': { formattedAddress: 'Gurugram (Gurgaon), Haryana, India', city: 'Gurgaon', country: 'India', latitude: 28.4595, longitude: 77.0266, source: 'OFFLINE_GEO_INDEX' },
  'gurugram': { formattedAddress: 'Gurugram, Haryana, India', city: 'Gurugram', country: 'India', latitude: 28.4595, longitude: 77.0266, source: 'OFFLINE_GEO_INDEX' },
  'ghaziabad': { formattedAddress: 'Ghaziabad, Uttar Pradesh, India', city: 'Ghaziabad', country: 'India', latitude: 28.6692, longitude: 77.4538, source: 'OFFLINE_GEO_INDEX' },
  'faridabad': { formattedAddress: 'Faridabad, Haryana, India', city: 'Faridabad', country: 'India', latitude: 28.4089, longitude: 77.3178, source: 'OFFLINE_GEO_INDEX' },
  'chandigarh': { formattedAddress: 'Chandigarh, India', city: 'Chandigarh', country: 'India', latitude: 30.7333, longitude: 76.7794, source: 'OFFLINE_GEO_INDEX' },
  'lucknow': { formattedAddress: 'Lucknow, Uttar Pradesh, India', city: 'Lucknow', country: 'India', latitude: 26.8467, longitude: 80.9462, source: 'OFFLINE_GEO_INDEX' },
  'kanpur': { formattedAddress: 'Kanpur, Uttar Pradesh, India', city: 'Kanpur', country: 'India', latitude: 26.4499, longitude: 80.3319, source: 'OFFLINE_GEO_INDEX' },
  'varanasi': { formattedAddress: 'Varanasi, Uttar Pradesh, India', city: 'Varanasi', country: 'India', latitude: 25.3176, longitude: 82.9739, source: 'OFFLINE_GEO_INDEX' },
  'agra': { formattedAddress: 'Agra, Uttar Pradesh, India', city: 'Agra', country: 'India', latitude: 27.1767, longitude: 78.0081, source: 'OFFLINE_GEO_INDEX' },
  'meerut': { formattedAddress: 'Meerut, Uttar Pradesh, India', city: 'Meerut', country: 'India', latitude: 28.9845, longitude: 77.7064, source: 'OFFLINE_GEO_INDEX' },
  'prayagraj': { formattedAddress: 'Prayagraj (Allahabad), Uttar Pradesh, India', city: 'Prayagraj', country: 'India', latitude: 25.4358, longitude: 81.8463, source: 'OFFLINE_GEO_INDEX' },
  'allahabad': { formattedAddress: 'Prayagraj, Uttar Pradesh, India', city: 'Prayagraj', country: 'India', latitude: 25.4358, longitude: 81.8463, source: 'OFFLINE_GEO_INDEX' },
  'dehradun': { formattedAddress: 'Dehradun, Uttarakhand, India', city: 'Dehradun', country: 'India', latitude: 30.3165, longitude: 78.0322, source: 'OFFLINE_GEO_INDEX' },
  'haridwar': { formattedAddress: 'Haridwar, Uttarakhand, India', city: 'Haridwar', country: 'India', latitude: 29.9457, longitude: 78.1642, source: 'OFFLINE_GEO_INDEX' },
  'shimla': { formattedAddress: 'Shimla, Himachal Pradesh, India', city: 'Shimla', country: 'India', latitude: 31.1048, longitude: 77.1734, source: 'OFFLINE_GEO_INDEX' },
  'srinagar': { formattedAddress: 'Srinagar, Jammu and Kashmir, India', city: 'Srinagar', country: 'India', latitude: 34.0837, longitude: 74.7973, source: 'OFFLINE_GEO_INDEX' },
  'jammu': { formattedAddress: 'Jammu, Jammu and Kashmir, India', city: 'Jammu', country: 'India', latitude: 32.7266, longitude: 74.8570, source: 'OFFLINE_GEO_INDEX' },
  'amritsar': { formattedAddress: 'Amritsar, Punjab, India', city: 'Amritsar', country: 'India', latitude: 31.6340, longitude: 74.8723, source: 'OFFLINE_GEO_INDEX' },
  'ludhiana': { formattedAddress: 'Ludhiana, Punjab, India', city: 'Ludhiana', country: 'India', latitude: 30.9010, longitude: 75.8573, source: 'OFFLINE_GEO_INDEX' },
  'jalandhar': { formattedAddress: 'Jalandhar, Punjab, India', city: 'Jalandhar', country: 'India', latitude: 31.3260, longitude: 75.5762, source: 'OFFLINE_GEO_INDEX' },

  // India - South
  'bengaluru': { formattedAddress: 'Bengaluru, Karnataka, India', city: 'Bengaluru', country: 'India', latitude: 12.9716, longitude: 77.5946, source: 'OFFLINE_GEO_INDEX' },
  'bangalore': { formattedAddress: 'Bengaluru, Karnataka, India', city: 'Bengaluru', country: 'India', latitude: 12.9716, longitude: 77.5946, source: 'OFFLINE_GEO_INDEX' },
  'hyderabad': { formattedAddress: 'Hyderabad, Telangana, India', city: 'Hyderabad', country: 'India', latitude: 17.3850, longitude: 78.4867, source: 'OFFLINE_GEO_INDEX' },
  'secunderabad': { formattedAddress: 'Secunderabad, Telangana, India', city: 'Secunderabad', country: 'India', latitude: 17.4399, longitude: 78.4983, source: 'OFFLINE_GEO_INDEX' },
  'chennai': { formattedAddress: 'Chennai, Tamil Nadu, India', city: 'Chennai', country: 'India', latitude: 13.0827, longitude: 80.2707, source: 'OFFLINE_GEO_INDEX' },
  'madras': { formattedAddress: 'Chennai, Tamil Nadu, India', city: 'Chennai', country: 'India', latitude: 13.0827, longitude: 80.2707, source: 'OFFLINE_GEO_INDEX' },
  'coimbatore': { formattedAddress: 'Coimbatore, Tamil Nadu, India', city: 'Coimbatore', country: 'India', latitude: 11.0168, longitude: 76.9558, source: 'OFFLINE_GEO_INDEX' },
  'madurai': { formattedAddress: 'Madurai, Tamil Nadu, India', city: 'Madurai', country: 'India', latitude: 9.9252, longitude: 78.1198, source: 'OFFLINE_GEO_INDEX' },
  'kochi': { formattedAddress: 'Kochi, Kerala, India', city: 'Kochi', country: 'India', latitude: 9.9312, longitude: 76.2673, source: 'OFFLINE_GEO_INDEX' },
  'cochin': { formattedAddress: 'Kochi, Kerala, India', city: 'Kochi', country: 'India', latitude: 9.9312, longitude: 76.2673, source: 'OFFLINE_GEO_INDEX' },
  'thiruvananthapuram': { formattedAddress: 'Thiruvananthapuram, Kerala, India', city: 'Thiruvananthapuram', country: 'India', latitude: 8.5241, longitude: 76.9366, source: 'OFFLINE_GEO_INDEX' },
  'trivandrum': { formattedAddress: 'Thiruvananthapuram, Kerala, India', city: 'Thiruvananthapuram', country: 'India', latitude: 8.5241, longitude: 76.9366, source: 'OFFLINE_GEO_INDEX' },
  'kozhikode': { formattedAddress: 'Kozhikode, Kerala, India', city: 'Kozhikode', country: 'India', latitude: 11.2588, longitude: 75.7804, source: 'OFFLINE_GEO_INDEX' },
  'visakhapatnam': { formattedAddress: 'Visakhapatnam, Andhra Pradesh, India', city: 'Visakhapatnam', country: 'India', latitude: 17.6868, longitude: 83.2185, source: 'OFFLINE_GEO_INDEX' },
  'vizag': { formattedAddress: 'Visakhapatnam, Andhra Pradesh, India', city: 'Visakhapatnam', country: 'India', latitude: 17.6868, longitude: 83.2185, source: 'OFFLINE_GEO_INDEX' },
  'vijayawada': { formattedAddress: 'Vijayawada, Andhra Pradesh, India', city: 'Vijayawada', country: 'India', latitude: 16.5062, longitude: 80.6480, source: 'OFFLINE_GEO_INDEX' },
  'guntur': { formattedAddress: 'Guntur, Andhra Pradesh, India', city: 'Guntur', country: 'India', latitude: 16.3067, longitude: 80.4365, source: 'OFFLINE_GEO_INDEX' },
  'tirupati': { formattedAddress: 'Tirupati, Andhra Pradesh, India', city: 'Tirupati', country: 'India', latitude: 13.6288, longitude: 79.4192, source: 'OFFLINE_GEO_INDEX' },
  'mysuru': { formattedAddress: 'Mysuru, Karnataka, India', city: 'Mysuru', country: 'India', latitude: 12.2958, longitude: 76.6394, source: 'OFFLINE_GEO_INDEX' },
  'mysore': { formattedAddress: 'Mysuru, Karnataka, India', city: 'Mysuru', country: 'India', latitude: 12.2958, longitude: 76.6394, source: 'OFFLINE_GEO_INDEX' },
  'mangaluru': { formattedAddress: 'Mangaluru, Karnataka, India', city: 'Mangaluru', country: 'India', latitude: 12.9141, longitude: 74.8560, source: 'OFFLINE_GEO_INDEX' },
  'mangalore': { formattedAddress: 'Mangaluru, Karnataka, India', city: 'Mangaluru', country: 'India', latitude: 12.9141, longitude: 74.8560, source: 'OFFLINE_GEO_INDEX' },
  'hubli': { formattedAddress: 'Hubballi-Dharwad, Karnataka, India', city: 'Hubli', country: 'India', latitude: 15.3647, longitude: 75.1240, source: 'OFFLINE_GEO_INDEX' },

  // India - West, Central, East
  'ahmedabad': { formattedAddress: 'Ahmedabad, Gujarat, India', city: 'Ahmedabad', country: 'India', latitude: 23.0225, longitude: 72.5714, source: 'OFFLINE_GEO_INDEX' },
  'surat': { formattedAddress: 'Surat, Gujarat, India', city: 'Surat', country: 'India', latitude: 21.1702, longitude: 72.8311, source: 'OFFLINE_GEO_INDEX' },
  'vadodara': { formattedAddress: 'Vadodara, Gujarat, India', city: 'Vadodara', country: 'India', latitude: 22.3072, longitude: 73.1812, source: 'OFFLINE_GEO_INDEX' },
  'rajkot': { formattedAddress: 'Rajkot, Gujarat, India', city: 'Rajkot', country: 'India', latitude: 22.3039, longitude: 70.8022, source: 'OFFLINE_GEO_INDEX' },
  'gandhinagar': { formattedAddress: 'Gandhinagar, Gujarat, India', city: 'Gandhinagar', country: 'India', latitude: 23.2156, longitude: 72.6369, source: 'OFFLINE_GEO_INDEX' },
  'jaipur': { formattedAddress: 'Jaipur, Rajasthan, India', city: 'Jaipur', country: 'India', latitude: 26.9124, longitude: 75.7873, source: 'OFFLINE_GEO_INDEX' },
  'jodhpur': { formattedAddress: 'Jodhpur, Rajasthan, India', city: 'Jodhpur', country: 'India', latitude: 26.2389, longitude: 73.0243, source: 'OFFLINE_GEO_INDEX' },
  'udaipur': { formattedAddress: 'Udaipur, Rajasthan, India', city: 'Udaipur', country: 'India', latitude: 24.5854, longitude: 73.7125, source: 'OFFLINE_GEO_INDEX' },
  'kota': { formattedAddress: 'Kota, Rajasthan, India', city: 'Kota', country: 'India', latitude: 25.2138, longitude: 75.8648, source: 'OFFLINE_GEO_INDEX' },
  'indore': { formattedAddress: 'Indore, Madhya Pradesh, India', city: 'Indore', country: 'India', latitude: 22.7196, longitude: 75.8577, source: 'OFFLINE_GEO_INDEX' },
  'bhopal': { formattedAddress: 'Bhopal, Madhya Pradesh, India', city: 'Bhopal', country: 'India', latitude: 23.2599, longitude: 77.4126, source: 'OFFLINE_GEO_INDEX' },
  'gwalior': { formattedAddress: 'Gwalior, Madhya Pradesh, India', city: 'Gwalior', country: 'India', latitude: 26.2183, longitude: 78.1828, source: 'OFFLINE_GEO_INDEX' },
  'jabalpur': { formattedAddress: 'Jabalpur, Madhya Pradesh, India', city: 'Jabalpur', country: 'India', latitude: 23.1815, longitude: 79.9864, source: 'OFFLINE_GEO_INDEX' },
  'raipur': { formattedAddress: 'Raipur, Chhattisgarh, India', city: 'Raipur', country: 'India', latitude: 21.2514, longitude: 81.6296, source: 'OFFLINE_GEO_INDEX' },
  'patna': { formattedAddress: 'Patna, Bihar, India', city: 'Patna', country: 'India', latitude: 25.5941, longitude: 85.1376, source: 'OFFLINE_GEO_INDEX' },
  'gaya': { formattedAddress: 'Gaya, Bihar, India', city: 'Gaya', country: 'India', latitude: 24.7914, longitude: 85.0002, source: 'OFFLINE_GEO_INDEX' },
  'ranchi': { formattedAddress: 'Ranchi, Jharkhand, India', city: 'Ranchi', country: 'India', latitude: 23.3441, longitude: 85.3096, source: 'OFFLINE_GEO_INDEX' },
  'jamshedpur': { formattedAddress: 'Jamshedpur, Jharkhand, India', city: 'Jamshedpur', country: 'India', latitude: 22.8046, longitude: 86.2029, source: 'OFFLINE_GEO_INDEX' },
  'dhanbad': { formattedAddress: 'Dhanbad, Jharkhand, India', city: 'Dhanbad', country: 'India', latitude: 23.7957, longitude: 86.4304, source: 'OFFLINE_GEO_INDEX' },
  'kolkata': { formattedAddress: 'Kolkata, West Bengal, India', city: 'Kolkata', country: 'India', latitude: 22.5726, longitude: 88.3639, source: 'OFFLINE_GEO_INDEX' },
  'calcutta': { formattedAddress: 'Kolkata, West Bengal, India', city: 'Kolkata', country: 'India', latitude: 22.5726, longitude: 88.3639, source: 'OFFLINE_GEO_INDEX' },
  'howrah': { formattedAddress: 'Howrah, West Bengal, India', city: 'Howrah', country: 'India', latitude: 22.5958, longitude: 88.2636, source: 'OFFLINE_GEO_INDEX' },
  'siliguri': { formattedAddress: 'Siliguri, West Bengal, India', city: 'Siliguri', country: 'India', latitude: 26.7271, longitude: 88.3953, source: 'OFFLINE_GEO_INDEX' },
  'bhubaneswar': { formattedAddress: 'Bhubaneswar, Odisha, India', city: 'Bhubaneswar', country: 'India', latitude: 20.2961, longitude: 85.8245, source: 'OFFLINE_GEO_INDEX' },
  'cuttack': { formattedAddress: 'Cuttack, Odisha, India', city: 'Cuttack', country: 'India', latitude: 20.4625, longitude: 85.8828, source: 'OFFLINE_GEO_INDEX' },
  'guwahati': { formattedAddress: 'Guwahati, Assam, India', city: 'Guwahati', country: 'India', latitude: 26.1445, longitude: 91.7362, source: 'OFFLINE_GEO_INDEX' },
  'goa': { formattedAddress: 'Panaji, Goa, India', city: 'Goa', country: 'India', latitude: 15.4909, longitude: 73.8278, source: 'OFFLINE_GEO_INDEX' },

  // International References
  'san francisco': { formattedAddress: 'San Francisco, CA, USA', city: 'San Francisco', country: 'United States', latitude: 37.7749, longitude: -122.4194, source: 'OFFLINE_GEO_INDEX' },
  'new york': { formattedAddress: 'New York, NY, USA', city: 'New York', country: 'United States', latitude: 40.7128, longitude: -74.0060, source: 'OFFLINE_GEO_INDEX' },
  'london': { formattedAddress: 'London, UK', city: 'London', country: 'United Kingdom', latitude: 51.5074, longitude: -0.1278, source: 'OFFLINE_GEO_INDEX' },
  'tokyo': { formattedAddress: 'Tokyo, Japan', city: 'Tokyo', country: 'Japan', latitude: 35.6762, longitude: 139.6503, source: 'OFFLINE_GEO_INDEX' },
  'sydney': { formattedAddress: 'Sydney NSW, Australia', city: 'Sydney', country: 'Australia', latitude: -33.8688, longitude: 151.2093, source: 'OFFLINE_GEO_INDEX' },
  'paris': { formattedAddress: 'Paris, France', city: 'Paris', country: 'France', latitude: 48.8566, longitude: 2.3522, source: 'OFFLINE_GEO_INDEX' },
  'los angeles': { formattedAddress: 'Los Angeles, CA, USA', city: 'Los Angeles', country: 'United States', latitude: 34.0522, longitude: -118.2437, source: 'OFFLINE_GEO_INDEX' }
};

export class GoogleGeocodingService {
  private static readonly GEOCODE_API_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
  private static readonly NOMINATIM_API_URL = 'https://nominatim.openstreetmap.org/search';

  public static async searchAddress(query: string): Promise<GeocodeResult> {
    const trimmed = query.trim().toLowerCase();
    const cacheKey = `geo_search:${trimmed}`;
    const cached = globalCache.get<GeocodeResult>(cacheKey);
    if (cached) return cached;

    // 1. PIN CODE RESOLUTION (Indian 6-digit PIN code)
    const pinMatch = query.match(/\b([1-9][0-9]{5})\b/);
    if (pinMatch && pinMatch[1]) {
      const pin = pinMatch[1];
      const pinResult = await this.resolveIndianPinCode(pin);
      if (pinResult) {
        globalCache.set(cacheKey, pinResult, config.cacheTtlSeconds * 1000);
        return pinResult;
      }
    }

    // 2. OFFLINE INDEX EXACT OR FUZZY MATCH
    for (const [key, val] of Object.entries(CITY_DATABASE)) {
      if (trimmed === key || trimmed.startsWith(key + ' ') || trimmed.includes(key)) {
        globalCache.set(cacheKey, val, config.cacheTtlSeconds * 1000);
        return val;
      }
    }

    // 3. GOOGLE MAPS GEOCODING API (if key is configured)
    if (config.hasGoogleMapsKey) {
      try {
        const url = `${this.GEOCODE_API_URL}?address=${encodeURIComponent(query)}&key=${encodeURIComponent(config.googleMapsApiKey)}`;
        const res = await fetch(url);
        const data = (await res.json()) as GoogleGeocodeApiResponse;

        if (data.status === 'OK' && data.results && data.results.length > 0) {
          const first = data.results[0]!;
          const cityComp = first.address_components?.find(c =>
            c.types.includes('locality') || c.types.includes('administrative_area_level_2') || c.types.includes('administrative_area_level_1')
          );
          const countryComp = first.address_components?.find(c => c.types.includes('country'));

          const result: GeocodeResult = {
            formattedAddress: first.formatted_address || query,
            city: cityComp?.long_name || query,
            country: countryComp?.long_name || '',
            latitude: first.geometry?.location?.lat || 28.6139,
            longitude: first.geometry?.location?.lng || 77.2090,
            source: 'GOOGLE_GEOCODING_LIVE'
          };

          globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
          return result;
        }
      } catch (err) {
        console.warn('[GoogleGeocoding] Google geocoding API error, trying open geocoders.', err);
      }
    }

    // 4. OPENSTREETMAP NOMINATIM LIVE RESOLVER (Worldwide & India with full PIN and locality resolution)
    try {
      const nomUrl = `${this.NOMINATIM_API_URL}?q=${encodeURIComponent(query)}&format=json&addressdetails=1&limit=1`;
      const nomRes = await fetch(nomUrl, {
        headers: {
          'User-Agent': 'BreatheWise-AI/1.0 (AirQualityDecisionSupport)'
        }
      });

      if (nomRes.ok) {
        const nomData = (await nomRes.json()) as NominatimResult[];
        if (nomData && nomData.length > 0) {
          const item = nomData[0]!;
          const cityName = item.address?.city || item.address?.town || item.address?.county || item.address?.state_district || item.address?.suburb || query;
          const countryName = item.address?.country || 'India';

          const result: GeocodeResult = {
            formattedAddress: item.display_name,
            city: cityName,
            country: countryName,
            latitude: parseFloat(item.lat),
            longitude: parseFloat(item.lon),
            source: 'GOOGLE_GEOCODING_LIVE'
          };

          globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
          return result;
        }
      }
    } catch (err) {
      console.warn('[GoogleGeocoding] Nominatim resolution error:', err);
    }

    // 5. SMART REGIONAL FALLBACK: If query mentions Indian keywords or looks Indian, default to Pune or Delhi (NOT SF)
    const isIndianQuery = /india|pune|delhi|mumbai|nagar|road|street|sector|colony|pur|bad|patil|gali|bazaar|chowk|rasta/i.test(query);
    const fallbackLocation = isIndianQuery ? CITY_DATABASE['pune']! : CITY_DATABASE['new delhi']!;
    
    const fallback: GeocodeResult = {
      ...fallbackLocation,
      formattedAddress: `${query}, India (Locality Estimate)`,
      city: query.split(',')[0] || query
    };

    globalCache.set(cacheKey, fallback, config.cacheTtlSeconds * 1000);
    return fallback;
  }

  public static async reverseGeocode(lat: number, lng: number): Promise<GeocodeResult> {
    const cacheKey = `geo_rev:${lat.toFixed(2)},${lng.toFixed(2)}`;
    const cached = globalCache.get<GeocodeResult>(cacheKey);
    if (cached) return cached;

    if (config.hasGoogleMapsKey) {
      try {
        const url = `${this.GEOCODE_API_URL}?latlng=${lat},${lng}&key=${encodeURIComponent(config.googleMapsApiKey)}`;
        const res = await fetch(url);
        const data = (await res.json()) as GoogleGeocodeApiResponse;

        if (data.status === 'OK' && data.results && data.results.length > 0) {
          const first = data.results[0]!;
          const cityComp = first.address_components?.find(c =>
            c.types.includes('locality') || c.types.includes('sublocality') || c.types.includes('administrative_area_level_2')
          );
          const countryComp = first.address_components?.find(c => c.types.includes('country'));

          const result: GeocodeResult = {
            formattedAddress: first.formatted_address || `Coordinates (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
            city: cityComp?.long_name || 'Local Area',
            country: countryComp?.long_name || '',
            latitude: lat,
            longitude: lng,
            source: 'GOOGLE_GEOCODING_LIVE'
          };

          globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
          return result;
        }
      } catch (err) {
        console.warn('[GoogleGeocoding] Reverse geocode error:', err);
      }
    }

    // Free OpenStreetMap reverse lookup
    try {
      const revUrl = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`;
      const res = await fetch(revUrl, {
        headers: {
          'User-Agent': 'BreatheWise-AI/1.0 (AirQualityDecisionSupport)'
        }
      });
      if (res.ok) {
        const data = (await res.json()) as { display_name?: string; address?: { city?: string; town?: string; village?: string; state?: string } };
        if (data && data.display_name) {
          const cityName = data.address?.city || data.address?.town || data.address?.village || 'Local Area';
          const result: GeocodeResult = {
            formattedAddress: data.display_name,
            city: cityName,
            country: 'India',
            latitude: lat,
            longitude: lng,
            source: 'GOOGLE_GEOCODING_LIVE'
          };
          globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
          return result;
        }
      }
    } catch {
      // Ignored
    }

    const closest = findClosestCity(lat, lng);
    const result: GeocodeResult = {
      formattedAddress: closest.name,
      city: closest.name.split(',')[0] || closest.name,
      country: closest.name.includes('India') ? 'India' : '',
      latitude: lat,
      longitude: lng,
      source: 'OFFLINE_GEO_INDEX'
    };
    globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
    return result;
  }

  private static async resolveIndianPinCode(pincode: string): Promise<GeocodeResult | null> {
    // 1. Try Live OpenStreetMap query for exact PIN code
    try {
      const nomUrl = `${this.NOMINATIM_API_URL}?postalcode=${pincode}&country=India&format=json&addressdetails=1&limit=1`;
      const res = await fetch(nomUrl, {
        headers: { 'User-Agent': 'BreatheWise-AI/1.0' }
      });
      if (res.ok) {
        const list = (await res.json()) as NominatimResult[];
        if (list && list.length > 0) {
          const item = list[0]!;
          const city = item.address?.city || item.address?.town || item.address?.county || item.address?.state_district || `PIN ${pincode}`;
          return {
            formattedAddress: `${city}, ${item.address?.state || ''} ${pincode}, India`,
            city: city,
            country: 'India',
            latitude: parseFloat(item.lat),
            longitude: parseFloat(item.lon),
            source: 'GOOGLE_GEOCODING_LIVE'
          };
        }
      }
    } catch (err) {
      console.warn(`[GoogleGeocoding] Live PIN lookup error for ${pincode}:`, err);
    }

    // 2. High-Accuracy Postal Prefix Resolution (2-digit circle prefix)
    const prefix = pincode.slice(0, 2);
    const circleInfo = INDIAN_PIN_PREFIX_MAP[prefix];
    if (circleInfo) {
      return {
        formattedAddress: `PIN Code ${pincode}, ${circleInfo.city}, ${circleInfo.state}, India`,
        city: circleInfo.city,
        country: 'India',
        latitude: circleInfo.lat,
        longitude: circleInfo.lng,
        source: 'OFFLINE_GEO_INDEX'
      };
    }

    return null;
  }
}
