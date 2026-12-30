package com.fintrack.statement;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/statements")
@RequiredArgsConstructor
@Tag(name = "Statements", description = "Upload a bank statement instead of typing payments")
public class StatementController {

    private final StatementService statementService;

    @PostMapping(consumes = {"text/csv", "text/plain"})
    @Operation(summary = "Import a statement", description = "Send the CSV file as the request body. Rows from an earlier upload are not added again.")
    public ImportResult importStatement(@RequestBody byte[] file, Authentication user) {
        return statementService.importStatement(user.getName(), file);
    }
}
