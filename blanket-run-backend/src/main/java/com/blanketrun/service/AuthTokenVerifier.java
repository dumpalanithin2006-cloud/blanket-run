package com.blanketrun.service;

import com.blanketrun.model.AuthSession;

public interface AuthTokenVerifier {
    AuthSession verify(String authorizationHeader);
}
