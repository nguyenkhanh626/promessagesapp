package com.team17.chatapp;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import java.util.TimeZone;

@SpringBootApplication
public class ChatappApplication {

	@Value("${app.timezone:Asia/Ho_Chi_Minh}")
	private String appTimezone;

	@PostConstruct
	public void initTimezone() {
		if (appTimezone != null && !appTimezone.isBlank()) {
			TimeZone.setDefault(TimeZone.getTimeZone(appTimezone.trim()));
		}
	}

	public static void main(String[] args) {
		TimeZone.setDefault(TimeZone.getTimeZone("Asia/Ho_Chi_Minh"));
		SpringApplication.run(ChatappApplication.class, args);
	}

}
