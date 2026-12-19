import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { isPhone } from '@/utils/validator'

export function useAuth() {
	const authStore = useAuthStore()
	const countdown = ref(0)
	let timer: number | null = null

	async function sendCode(phone: string): Promise<void> {
		if (!isPhone(phone)) {
			uni.showToast({ title: '请输入正确的手机号', icon: 'none' })
			return
		}
		// 短信服务暂未接入，先提示不可用
		uni.showToast({ title: '验证码暂不可用', icon: 'none' })
	}

	async function login(phone: string, code: string): Promise<void> {
		await authStore.login(phone, code)
	}

	async function loginByPassword(phone: string, password: string): Promise<void> {
		await authStore.loginByPassword(phone, password)
	}

	async function register(phone: string, password: string): Promise<void> {
		await authStore.register(phone, password)
	}

	function stopCountdown(): void {
		if (timer !== null) {
			clearInterval(timer)
			timer = null
		}
	}

	return { authStore, countdown, sendCode, login, loginByPassword, register, stopCountdown }
}
