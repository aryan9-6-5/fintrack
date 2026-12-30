package com.fintrack.common.exception;

/** The uploaded statement could not be used. The message is shown to the person. */
public class BadStatementException extends RuntimeException {
    public BadStatementException(String message) {
        super(message);
    }
}
