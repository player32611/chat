<template>
	<view class="login-page">
		<view class="login-header">
			<text class="login-title">聊天室</text>
			<text class="login-subtitle">{{ modeSubtitle }}</text>
		</view>

		<view class="login-form">
			<view class="form-item">
				<IconFont name="phone" :size="36" color="#999999" />
				<input
					v-model="phone"
					class="form-input"
					type="number"
					maxlength="11"
					placeholder="请输入手机号"
				/>
			</view>

			<!-- 验证码登录 -->
			<view v-if="mode === 'code'" class="form-item">
				<IconFont name="verify" :size="36" color="#999999" />
				<input
					v-model="code"
					class="form-input"
					type="number"
					maxlength="6"
					placeholder="请输入验证码"
				/>
				<view
					class="code-btn"
					:class="{ 'code-btn-disabled': countdown > 0 }"
					@click="handleSendCode"
				>
					<text>{{ countdown > 0 ? `${countdown}s` : '获取验证码' }}</text>
				</view>
			</view>

			<!-- 密码登录 / 注册 -->
			<view v-else class="form-item">
				<IconFont name="lock" :size="36" color="#999999" />
				<input
					v-model="password"
					class="form-input"
					password
					maxlength="20"
					placeholder="请输入密码（6-20位）"
				/>
			</view>

			<view v-if="mode === 'register'" class="form-item">
				<IconFont name="lock" :size="36" color="#999999" />
				<input
					v-model="confirmPassword"
					class="form-input"
					password
					maxlength="20"
					placeholder="请再次输入密码"
				/>
			</view>

			<button class="login-btn" :loading="loading" :disabled="loading" @click="handleSubmit">
				{{ submitText }}
			</button>

			<view class="mode-switch">
				<text
					v-for="item in modes"
					:key="item.value"
					class="mode-item"
					:class="{ 'mode-item-active': mode === item.value }"
					@click="switchMode(item.value)"
				>
					{{ item.label }}
				</text>
			</view>
		</view>
	</view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow, onUnload } from '@dcloudio/uni-app'
import IconFont from '@/components/IconFont.vue'
import { useAuth } from '@/composables/useAuth'
import { isPassword, isPhone } from '@/utils/validator'

type LoginMode = 'code' | 'password' | 'register'

const modes: { value: LoginMode; label: string }[] = [
	{ value: 'code', label: '验证码登录' },
	{ value: 'password', label: '密码登录' },
	{ value: 'register', label: '注册' },
]

const { authStore, countdown, sendCode, login, loginByPassword, register, stopCountdown } = useAuth()

const mode = ref<LoginMode>('code')
const phone = ref('')
const code = ref('')
const password = ref('')
const confirmPassword = ref('')
const loading = ref(false)

const modeSubtitle = computed(() => {
	if (mode.value === 'password') return '密码登录'
	if (mode.value === 'register') return '注册新账号'
	return '手机号验证码登录'
})

const submitText = computed(() => (mode.value === 'register' ? '注册' : '登录'))

onShow(() => {
	if (authStore.isLoggedIn) {
		uni.reLaunch({ url: '/pages/conversation/list' })
	}
})

onUnload(() => {
	stopCountdown()
})

function switchMode(value: LoginMode): void {
	mode.value = value
	code.value = ''
	password.value = ''
	confirmPassword.value = ''
}

async function handleSendCode(): Promise<void> {
	if (countdown.value > 0) return
	await sendCode(phone.value)
}

async function handleSubmit(): Promise<void> {
	if (!isPhone(phone.value)) {
		uni.showToast({ title: '请输入正确的手机号', icon: 'none' })
		return
	}
	if (mode.value === 'code') {
		if (code.value.length !== 6) {
			uni.showToast({ title: '请输入6位验证码', icon: 'none' })
			return
		}
		await doSubmit(() => login(phone.value, code.value), '登录成功')
		return
	}
	if (!isPassword(password.value)) {
		uni.showToast({ title: '密码需为6-20位', icon: 'none' })
		return
	}
	if (mode.value === 'register') {
		if (password.value !== confirmPassword.value) {
			uni.showToast({ title: '两次输入的密码不一致', icon: 'none' })
			return
		}
		await doSubmit(() => register(phone.value, password.value), '注册成功')
		return
	}
	await doSubmit(() => loginByPassword(phone.value, password.value), '登录成功')
}

async function doSubmit(action: () => Promise<void>, successText: string): Promise<void> {
	loading.value = true
	try {
		await action()
		uni.showToast({ title: successText, icon: 'success' })
		uni.reLaunch({ url: '/pages/conversation/list' })
	} catch {
		// 错误提示已在请求层统一处理
	} finally {
		loading.value = false
	}
}
</script>

<style lang="scss" scoped>
.login-page {
	min-height: 100vh;
	padding: 0 $space-lg;
	background: linear-gradient(180deg, $color-primary 0%, $color-bg 40%);
}

.login-header {
	padding: 160rpx 0 80rpx;

	.login-title {
		display: block;
		font-size: 64rpx;
		font-weight: 700;
		color: #ffffff;
	}

	.login-subtitle {
		display: block;
		margin-top: $space-sm;
		font-size: 28rpx;
		color: rgba(255, 255, 255, 0.85);
	}
}

.login-form {
	padding: $space-lg;
	background: $color-bg-white;
	border-radius: $radius-lg;
}

.form-item {
	display: flex;
	align-items: center;
	height: 100rpx;
	border-bottom: 1rpx solid $color-border;

	.form-input {
		flex: 1;
		height: 100%;
		margin-left: $space-sm;
		font-size: 30rpx;
	}

	.code-btn {
		padding: 12rpx 0 12rpx 24rpx;
		font-size: 26rpx;
		color: $color-primary;
	}

	.code-btn-disabled {
		color: $color-text-secondary;
	}
}

.login-btn {
	margin-top: $space-xl;
	font-size: 32rpx;
	color: #ffffff;
	background: $color-primary;
	border-radius: $radius-md;

	&::after {
		border: none;
	}
}

.mode-switch {
	display: flex;
	justify-content: center;
	margin-top: $space-lg;

	.mode-item {
		font-size: 26rpx;
		color: $color-text-secondary;
	}

	.mode-item + .mode-item {
		margin-left: $space-xl;
	}

	.mode-item-active {
		color: $color-primary;
		font-weight: 500;
	}
}
</style>
