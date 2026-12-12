package com.chat.service;

import com.chat.model.entity.User;

/**
 * 认证业务接口。
 */
public interface AuthService {

	/**
	 * 手机号验证码登录（首次登录隐式注册），返回用户。
	 */
	User login(String phone, String code);

	/**
	 * 手机号密码登录，返回用户。
	 */
	User passwordLogin(String phone, String password);

	/**
	 * 手机号密码注册（昵称自动生成），返回用户。
	 */
	User register(String phone, String password);
}
