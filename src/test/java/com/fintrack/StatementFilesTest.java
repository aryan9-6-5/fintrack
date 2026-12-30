package com.fintrack;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** Made-up statements in six bank layouts, with known problems in them. See docs/EVALUATION.md. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class StatementFilesTest {

    private static final Path FILES = Path.of("src/test/resources/statements");
    private static final int MOST_EXTRA_ALERTS = 6;

    @Autowired
    private MockMvc mockMvc;

    static Stream<String> files() throws IOException {
        return Files.readAllLines(FILES.resolve("expected.csv")).stream().filter(l -> l.contains(",TOTAL,")).map(l -> l.split(",")[0]);
    }

    @ParameterizedTest
    @MethodSource("files")
    @DisplayName("Every row is read, every planted problem is found, and extra alerts stay few")
    void findsWhatWasPlanted(String name) throws Exception {
        String token = JsonPath.read(mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"files@example.com\",\"password\":\"secure123\"}")).andReturn().getResponse().getContentAsString(), "$.token");
        List<String[]> expected = Files.readAllLines(FILES.resolve("expected.csv")).stream().map(l -> l.split(",", -1)).filter(l -> l[0].equals(name)).toList();

        String result = mockMvc.perform(post("/api/statements").header("Authorization", "Bearer " + token).contentType("text/csv")
                .content(Files.readAllBytes(FILES.resolve(name + ".csv")))).andReturn().getResponse().getContentAsString();
        assertThat((Integer) JsonPath.read(result, "$.imported")).isEqualTo(Integer.parseInt(expected.get(0)[4]));
        assertThat((Integer) JsonPath.read(result, "$.skipped")).isZero();

        List<Map<String, Object>> payments = JsonPath.read(read("/api/transactions", token), "$[?(@.type=='EXPENSE')]");
        BigDecimal spent = payments.stream().map(p -> new BigDecimal(p.get("amount").toString())).reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(spent).isEqualByComparingTo(expected.get(0)[3]);

        List<Map<String, Object>> alerts = JsonPath.read(read("/api/insights", token), "$.alerts");
        List<String> found = alerts.stream().map(a -> a.get("type") + " " + a.get("date") + " " + new BigDecimal(a.get("amount").toString()).stripTrailingZeros().toPlainString()).toList();
        assertThat(found).containsAll(expected.stream().skip(1)
                .map(e -> e[1] + " " + e[2] + " " + new BigDecimal(e[3]).stripTrailingZeros().toPlainString()).toList());
        assertThat(found.size() - (expected.size() - 1)).as("extra alerts: %s", found).isLessThanOrEqualTo(MOST_EXTRA_ALERTS);
    }

    private String read(String path, String token) throws Exception {
        return mockMvc.perform(get(path).header("Authorization", "Bearer " + token)).andReturn().getResponse().getContentAsString();
    }
}
