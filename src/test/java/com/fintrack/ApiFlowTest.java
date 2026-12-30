package com.fintrack;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** The whole application, called the way a client calls it. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ApiFlowTest {

    @Autowired
    private MockMvc mockMvc;

    private String token;

    @BeforeEach
    void signUp() throws Exception {
        String body = register("me@example.com").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        token = JsonPath.read(body, "$.token");
    }

    private ResultActions register(String email) throws Exception {
        return mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"secure123\"}"));
    }

    private String transaction(String amount, String category) {
        return "{\"amount\":" + amount + ",\"type\":\"EXPENSE\",\"category\":\"" + category + "\"}";
    }

    private ResultActions add(String json) throws Exception {
        return mockMvc.perform(post("/api/transactions").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    @DisplayName("Summary adds up each category")
    void summaryGroupsByCategory() throws Exception {
        add(transaction("10.50", "Food"));
        add(transaction("20.25", "Food"));
        mockMvc.perform(get("/api/transactions/summary").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].category").value("Food"))
                .andExpect(jsonPath("$[0].totalAmount").value(30.75));
    }

    @Test
    @DisplayName("Summary can be limited to a month")
    void summaryFiltersByMonth() throws Exception {
        add(transaction("10", "Food"));
        LocalDate today = LocalDate.now();
        mockMvc.perform(get("/api/transactions/summary").header("Authorization", "Bearer " + token)
                        .param("month", "" + today.getMonthValue()).param("year", "" + today.getYear()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mockMvc.perform(get("/api/transactions/summary").header("Authorization", "Bearer " + token)
                        .param("year", "" + (today.getYear() - 1)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    @DisplayName("A transaction of three times the average is flagged, under the documented name")
    void flagsUnusualAmount() throws Exception {
        add(transaction("100", "Food")).andExpect(jsonPath("$.isFlagged").value(false));
        add(transaction("300", "Phone")).andExpect(jsonPath("$.isFlagged").value(true));
    }

    @Test
    @DisplayName("Editing a transaction compares it with the others, not with itself")
    void editIgnoresOwnAmount() throws Exception {
        add(transaction("100", "Food"));
        String body = add(transaction("100", "Phone")).andReturn().getResponse().getContentAsString();
        Integer id = JsonPath.read(body, "$.id");
        mockMvc.perform(put("/api/transactions/" + id).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(transaction("300", "Phone")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.isFlagged").value(true));
    }

    @Test
    @DisplayName("Registering the same email twice is a 400")
    void duplicateEmail() throws Exception {
        register("me@example.com").andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Bad input is a 400, not a server error")
    void badInput() throws Exception {
        add("{not json").andExpect(status().isBadRequest());
        add("{\"amount\":5,\"type\":\"GIFT\",\"category\":\"Food\"}").andExpect(status().isBadRequest());
        add(transaction("123456789012345678901234567890", "Food")).andExpect(status().isBadRequest());
        add(transaction("5", "x".repeat(300))).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/transactions/abc").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("An address that does not exist is a 404")
    void unknownPath() throws Exception {
        mockMvc.perform(get("/nothing-here").header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());
    }
}
