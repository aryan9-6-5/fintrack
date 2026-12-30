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

import java.nio.file.Files;
import java.nio.file.Path;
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

    private ResultActions upload(byte[] file) throws Exception {
        return mockMvc.perform(post("/api/statements").header("Authorization", "Bearer " + token).contentType("text/csv").content(file));
    }

    private ResultActions read(String path) throws Exception {
        return mockMvc.perform(get(path).header("Authorization", "Bearer " + token));
    }

    @Test
    @DisplayName("The sample statement: four real problems found, and nothing else")
    void sampleStatement() throws Exception {
        byte[] sample = Files.readAllBytes(Path.of("src/main/resources/static/sample.csv"));
        upload(sample).andExpect(status().isOk()).andExpect(jsonPath("$.skipped").value(0)).andExpect(jsonPath("$.alreadyThere").value(0));
        read("/api/insights").andExpect(status().isOk())
                .andExpect(jsonPath("$.alerts[*].type").value(org.hamcrest.Matchers.containsInAnyOrder(
                        "NEW_AND_LARGE", "UNUSUAL_AMOUNT", "PRICE_RISE", "DOUBLE_CHARGE")))
                .andExpect(jsonPath("$.monthlyPayments[*].merchant").value(org.hamcrest.Matchers.contains(
                        "Rent Lakeview Homes", "Fithouse Gym", "Streamly Streaming", "Tunebox Music")));
        upload(sample).andExpect(jsonPath("$.imported").value(0));
        read("/api/transactions/summary?month=10&year=2026").andExpect(jsonPath("$[?(@.category=='Shopping')].totalAmount").value(2498.0));
    }

    @Test
    @DisplayName("A file that is not a statement is a 400 with a reason")
    void notAStatement() throws Exception {
        upload("hello".getBytes()).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    @DisplayName("Regular rent is compared with rent, not with coffee, and a salary does not hide spending")
    void comparesLikeWithLike() throws Exception {
        add(transaction("100", "Food"));
        add("{\"amount\":90000,\"type\":\"INCOME\",\"category\":\"Salary\"}").andExpect(jsonPath("$.isFlagged").value(false));
        add(transaction("5000", "Rent")).andExpect(jsonPath("$.isFlagged").value(true));
        add(transaction("5000", "Rent"));
        add(transaction("5000", "Rent")).andExpect(jsonPath("$.isFlagged").value(false));
    }

    @Test
    @DisplayName("The date and merchant can be given, and an edit without them keeps them")
    void keepsDate() throws Exception {
        String body = add("{\"amount\":5,\"type\":\"EXPENSE\",\"category\":\"Food\",\"merchant\":\"Cafe\",\"date\":\"2026-01-02\"}")
                .andExpect(jsonPath("$.date").value("2026-01-02")).andReturn().getResponse().getContentAsString();
        Integer id = JsonPath.read(body, "$.id");
        mockMvc.perform(put("/api/transactions/" + id).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(transaction("6", "Food")))
                .andExpect(jsonPath("$.date").value("2026-01-02")).andExpect(jsonPath("$.merchant").value("Cafe"));
    }

    @Test
    @DisplayName("Deleting the account removes it, and its token stops working")
    void deleteAccount() throws Exception {
        add(transaction("10", "Food"));
        mockMvc.perform(delete("/api/account").header("Authorization", "Bearer " + token)).andExpect(status().isNoContent());
        read("/api/transactions").andExpect(status().isUnauthorized());
    }
}
