import { StorageService } from './storage';

/**
 * SmsService - Integration for real SMS sending
 * Default: Eskiz.uz (standard in Uzbekistan)
 */

let cachedToken = localStorage.getItem('eskiz_token');

export const SmsService = {
    /**
     * Authenticate with Eskiz.uz
     */
    getToken: async () => {
        if (cachedToken) return cachedToken;

        const settings = StorageService.getSettings();
        if (!settings.sms_email || !settings.sms_password) return null;

        try {
            const response = await fetch('/api-eskiz/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: settings.sms_email,
                    password: settings.sms_password
                })
            });
            const data = await response.json();

            if (response.ok && data.data && data.data.token) {
                cachedToken = data.data.token;
                localStorage.setItem('eskiz_token', cachedToken);
                return { token: cachedToken };
            } else {
                return { error: data.message || 'Login yoki parol xato' };
            }
        } catch (error) {
            console.error('Eskiz Auth Error:', error);
            return { error: 'Tarmoq xatosi yoki Eskiz.uz bilan bog\'lanib bo\'lmadi' };
        }
    },

    /**
     * Send SMS code
     */
    sendCode: async (phone, code) => {
        // Prepare phone number (remove + and spaces)
        const cleanPhone = phone.replace(/\D/g, '');

        const settings = StorageService.getSettings();

        // If credentials are not set, return mock success for testing
        if (!settings.sms_email || !settings.sms_password) {
            console.warn('⚠️ SMS Credentials not set in Storage. Falling back to MOCK.');
            return { success: true, isMock: true, code };
        }

        const auth = await SmsService.getToken();
        if (auth.error) return { success: false, error: auth.error };
        const token = auth.token;

        try {
            const response = await fetch('/api-eskiz/message/sms/send', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    mobile_phone: cleanPhone,
                    message: `Bu Eskiz dan test: ${code}`,
                    from: '4545', // Default nickname from Eskiz
                    callback_url: ''
                })
            });
            const data = await response.json();
            return { success: data.status === 'waiting' || data.status === 'success', data };
        } catch (error) {
            console.error('SMS Send Error:', error);
            return { success: false, error: error.message };
        }
    }
};
