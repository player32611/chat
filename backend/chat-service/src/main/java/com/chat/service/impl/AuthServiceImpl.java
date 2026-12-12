package com.chat.service.impl;

import com.chat.common.exception.BusinessException;
import com.chat.model.entity.User;
import com.chat.service.AuthService;
import com.chat.service.SmsService;
import com.chat.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * 认证业务实现。
 */
@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

	private final SmsService smsService;
	private final UserService userService;
	private final PasswordEncoder passwordEncoder;

	@Override
	public User login(String phone, String code) {
		smsService.verifyCode(phone, code);
		return userService.findOrCreateByPhone(phone);
	}

	@Override
	public User passwordLogin(String phone, String password) {
		User user = userService.getByPhone(phone);
		if (user == null) {
			throw new BusinessException("该手机号未注册，请先注册");
		}
		if (user.getPassword() == null) {
			throw new BusinessException("该账号未设置密码，请使用验证码登录");
		}
		if (!passwordEncoder.matches(password, user.getPassword())) {
			throw new BusinessException("密码错误");
		}
		return user;
	}

	@Override
	public User register(String phone, String password) {
		if (userService.getByPhone(phone) != null) {
			throw new BusinessException("该手机号已注册");
		}
		return userService.createUser(phone, passwordEncoder.encode(password));
	}
}
