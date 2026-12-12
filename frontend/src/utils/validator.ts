/** 校验手机号格式 */
export function isPhone(phone: string): boolean {
	return /^1\d{10}$/.test(phone)
}

/** 校验密码格式（6~20 位） */
export function isPassword(password: string): boolean {
	return password.length >= 6 && password.length <= 20
}
