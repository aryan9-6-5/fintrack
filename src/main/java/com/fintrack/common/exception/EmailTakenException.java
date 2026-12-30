package com.fintrack.common.exception;

public class EmailTakenException extends IllegalArgumentException {
    public EmailTakenException() {
        super("Email is already registered");
    }
}
