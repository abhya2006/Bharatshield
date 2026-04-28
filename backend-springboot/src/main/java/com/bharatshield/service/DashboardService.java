package com.bharatshield.service;

import com.bharatshield.dto.DashboardSummaryResponse;
import com.bharatshield.enums.TransactionStatus;
import com.bharatshield.repository.TransactionRepository;
import org.springframework.stereotype.Service;

@Service
public class DashboardService {
    private final TransactionRepository transactionRepository;
    private final TransactionService transactionService;

    public DashboardService(TransactionRepository transactionRepository, TransactionService transactionService) {
        this.transactionRepository = transactionRepository;
        this.transactionService = transactionService;
    }

    public DashboardSummaryResponse summary() {
        return new DashboardSummaryResponse(
                transactionRepository.count(),
                transactionRepository.countByStatus(TransactionStatus.ALLOWED),
                transactionRepository.countByStatus(TransactionStatus.CHALLENGED),
                transactionRepository.countByStatus(TransactionStatus.BLOCKED),
                transactionRepository.countByStatus(TransactionStatus.DELAYED),
                transactionService.recent()
        );
    }
}
