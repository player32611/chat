/** 后端接口基地址：构建期通过环境变量注入，未配置时回退本地开发地址 */
export const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080'

/** WebSocket 地址：显式配置优先；未配置 / 留空时 H5 按当前同源自动推导，小程序 / App 需显式配置 */
export const WS_URL = resolveWsUrl(import.meta.env.VITE_WS_URL)

function resolveWsUrl(raw?: string): string {
	if (raw) return raw
	// H5 同源部署：按页面协议 / 域名推导 ws/wss；小程序 / App 编译期无 location，退回本地默认值
	if (typeof location !== 'undefined' && location.host) {
		return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
	}
	return 'ws://localhost:8080/ws'
}

/** 成功状态码 */
export const CODE_SUCCESS = 200

/** 未登录状态码 */
export const CODE_UNAUTHORIZED = 401

/** 本地存储 token key */
export const TOKEN_KEY = 'chat_token'

/** 单文件上传大小上限（字节，10MB，与后端 spring.servlet.multipart.max-file-size 保持一致） */
export const MAX_IMAGE_SIZE = 10 * 1024 * 1024
