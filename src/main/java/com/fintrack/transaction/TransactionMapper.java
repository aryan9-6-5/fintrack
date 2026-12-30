package com.fintrack.transaction;

import com.fintrack.transaction.dto.TransactionRequest;
import com.fintrack.transaction.dto.TransactionResponse;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;

@Mapper(componentModel = "spring")
public interface TransactionMapper {

    @Mapping(target = "date", source = "occurredOn")
    TransactionResponse toResponse(Transaction transaction);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "user", ignore = true)
    @Mapping(target = "isFlagged", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "occurredOn", source = "date")
    Transaction toEntity(TransactionRequest request);
    
    @Mapping(target = "id", ignore = true)
    @Mapping(target = "user", ignore = true)
    @Mapping(target = "flagged", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    // Older clients do not send these two, so leaving them out keeps what is stored.
    @Mapping(target = "occurredOn", source = "date", nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    @Mapping(target = "merchant", nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    void updateEntityFromRequest(TransactionRequest request, @MappingTarget Transaction transaction);
}
