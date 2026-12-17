-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: warranty_db
-- ------------------------------------------------------
-- Server version	10.4.32-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `admins`
--

DROP TABLE IF EXISTS `admins`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `admins` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `email` varchar(254) NOT NULL,
  `password_hash` varchar(255) NOT NULL COMMENT 'argon2id/bcrypt hash — never plain text',
  `role` enum('super_admin','warranty_reviewer') NOT NULL DEFAULT 'warranty_reviewer',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `last_login_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admins_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `admins`
--

LOCK TABLES `admins` WRITE;
/*!40000 ALTER TABLE `admins` DISABLE KEYS */;
/*!40000 ALTER TABLE `admins` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `app_settings`
--

DROP TABLE IF EXISTS `app_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `app_settings` (
  `setting_key` varchar(64) NOT NULL,
  `setting_value` varchar(255) NOT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `app_settings`
--

LOCK TABLES `app_settings` WRITE;
/*!40000 ALTER TABLE `app_settings` DISABLE KEYS */;
INSERT INTO `app_settings` VALUES ('media_initial_seeded','1','2026-12-01 05:17:04'),('product_list_2026_12_seeded','1','2026-12-17 10:28:11'),('product_warranty_unset_2026_12','1','2026-12-17 10:36:51'),('qr_video_feedback1','','2026-12-17 06:10:51'),('qr_video_video-demo1','','2026-12-17 11:43:15');
/*!40000 ALTER TABLE `app_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customers`
--

DROP TABLE IF EXISTS `customers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `customers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `email` varchar(254) NOT NULL,
  `mobile` char(10) NOT NULL COMMENT '10-digit Indian mobile number, digits only',
  `password_hash` varchar(255) NOT NULL COMMENT 'argon2id/bcrypt hash — never plain text',
  `address_line` varchar(255) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `pincode` char(6) DEFAULT NULL,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `email_verified_at` datetime DEFAULT NULL,
  `last_login_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_customers_email` (`email`),
  UNIQUE KEY `uq_customers_mobile` (`mobile`),
  KEY `idx_customers_name` (`name`),
  KEY `idx_customers_status_created` (`status`,`created_at`),
  CONSTRAINT `chk_customers_mobile` CHECK (`mobile` regexp '^[6-9][0-9]{9}$'),
  CONSTRAINT `chk_customers_pincode` CHECK (`pincode` is null or `pincode` regexp '^[0-9]{6}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customers`
--

LOCK TABLES `customers` WRITE;
/*!40000 ALTER TABLE `customers` DISABLE KEYS */;
/*!40000 ALTER TABLE `customers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `email_otps`
--

DROP TABLE IF EXISTS `email_otps`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `email_otps` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(191) NOT NULL,
  `otp` varchar(10) NOT NULL,
  `purpose` enum('verify_email','reset_password') NOT NULL,
  `expires_at` datetime NOT NULL,
  `is_used` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_email_purpose` (`email`,`purpose`,`is_used`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `email_otps`
--

LOCK TABLES `email_otps` WRITE;
/*!40000 ALTER TABLE `email_otps` DISABLE KEYS */;
/*!40000 ALTER TABLE `email_otps` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inquiries`
--

DROP TABLE IF EXISTS `inquiries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inquiries` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `kind` enum('service','career','partner','consultation') NOT NULL,
  `reference_no` varchar(50) NOT NULL,
  `name` varchar(150) NOT NULL,
  `email` varchar(191) NOT NULL,
  `mobile` varchar(20) NOT NULL,
  `city` varchar(100) DEFAULT NULL,
  `status` enum('new','contacted','in_progress','assigned','technician_visit','under_service','resolved','closed') NOT NULL DEFAULT 'new',
  `details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `file_url` varchar(512) DEFAULT NULL,
  `admin_notes` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `engineer_name` varchar(150) DEFAULT NULL,
  `engineer_contact` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_inquiries_ref` (`reference_no`),
  KEY `idx_inquiries_kind_status` (`kind`,`status`),
  KEY `idx_inquiries_created` (`created_at`),
  CONSTRAINT `inquiries_chk_1` CHECK (json_valid(`details`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inquiries`
--

LOCK TABLES `inquiries` WRITE;
/*!40000 ALTER TABLE `inquiries` DISABLE KEYS */;
/*!40000 ALTER TABLE `inquiries` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `media_items`
--

DROP TABLE IF EXISTS `media_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `media_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `type` enum('article','video','social') NOT NULL DEFAULT 'article',
  `title` varchar(255) NOT NULL,
  `source` varchar(120) NOT NULL,
  `published_label` varchar(80) NOT NULL,
  `url` varchar(1000) NOT NULL,
  `excerpt` text NOT NULL,
  `badge` varchar(80) NOT NULL,
  `picture_key` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_media_type_created` (`type`,`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `media_items`
--

LOCK TABLES `media_items` WRITE;
/*!40000 ALTER TABLE `media_items` DISABLE KEYS */;
INSERT INTO `media_items` VALUES (1,'video','Hybrid Inverter vs Traditional UPS: Understanding The Difference','YouTube','July 2026','https://www.youtube.com','A 5-minute technical guide explaining sub-10ms switchover, solar priority routing, and lithium battery management.','Explainer Video',NULL,'2026-12-01 05:17:04','2026-12-01 05:17:04'),(2,'social','From Butterfly Appliances Heritage to Modern Clean Tech Manufacturing','Instagram','August 2026','https://www.instagram.com','Four decades of precision manufacturing excellence now channelled into creating India\'s most dependable solar and energy storage hardware.','Company Story',NULL,'2026-12-01 05:17:04','2026-12-01 05:17:04'),(3,'article','Empowering Distributed Solar: How Olitec is Solving Peak Load Challenges','Renewable Tech Review','September 2026','https://www.linkedin.com/company/olitec','With built-in peak shaving and smart time-of-use scheduling, Olitec inverters reduce grid strain while ensuring uninterrupted hospital and factory uptime.','Press Release',NULL,'2026-12-01 05:17:04','2026-12-01 05:17:04'),(4,'social','Why Indian Commercial Installations Require Unbalanced Three-Phase Inverters','LinkedIn Post','October 2026','https://www.linkedin.com/company/olitec','Real-world commercial sites rarely have equal loads across R, Y, and B phases. Our OLI-3H series supports up to 100% phase imbalance safely.','Technical Note',NULL,'2026-12-01 05:17:04','2026-12-01 05:17:04'),(5,'video','Inside Olitec\'s R&D Facility: Powering 24/7 Clean Energy with LFP Batteries','YouTube','October 2026','https://www.youtube.com','Take an exclusive walkthrough of our state-of-the-art power electronics testing and passive convection thermal validation labs.','Video Tour',NULL,'2026-12-01 05:17:04','2026-12-01 05:17:04'),(6,'article','Olitec Unveils Next-Gen Hybrid Inverters & LFP Storage Systems in Tamil Nadu','Clean Energy India','November 2026','https://www.linkedin.com/company/olitec','Olitec\'s new manufacturing facility in Katpadi, Vellore begins delivery of indigenous single-phase and three-phase hybrid inverters engineered for Indian grid resilience.','Industry Feature',NULL,'2026-12-01 05:17:04','2026-12-01 05:17:04');
/*!40000 ALTER TABLE `media_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `products`
--

DROP TABLE IF EXISTS `products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `products` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `slug` varchar(150) NOT NULL,
  `name` varchar(150) NOT NULL,
  `model_number` varchar(100) NOT NULL,
  `category` varchar(100) NOT NULL,
  `phase` varchar(20) DEFAULT NULL,
  `capacity` varchar(50) DEFAULT NULL,
  `short_description` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `warranty_months` smallint(5) unsigned DEFAULT NULL,
  `price_inr` decimal(10,2) NOT NULL DEFAULT 0.00,
  `image_url` varchar(512) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `show_on_website` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_products_slug` (`slug`),
  UNIQUE KEY `uq_products_model` (`model_number`),
  KEY `idx_products_category` (`category`,`is_active`)
) ENGINE=InnoDB AUTO_INCREMENT=39 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `products`
--

LOCK TABLES `products` WRITE;
/*!40000 ALTER TABLE `products` DISABLE KEYS */;
INSERT INTO `products` VALUES (1,'oli-1h3l','Single Phase Hybrid 3 kW Low Voltage Inverter','OLI-1H3L','LV Inverter','Single','3 kW','Single Phase Hybrid 3 kW Low Voltage Inverter','',NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:38:32'),(2,'oli-1h3-6l','Single Phase Hybrid 3.6 kW Low Voltage Inverter','OLI-1H3.6L','LV Inverter','Single','3.6 kW','Single Phase Hybrid 3.6 kW Low Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(3,'oli-1h4l','Single Phase Hybrid 4 kW Low Voltage Inverter','OLI-1H4L','LV Inverter','Single','4 kW','Single Phase Hybrid 4 kW Low Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(4,'oli-1h4-6l','Single Phase Hybrid 4.6 kW Low Voltage Inverter','OLI-1H4.6L','LV Inverter','Single','4.6 kW','Single Phase Hybrid 4.6 kW Low Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(5,'oli-1h5l','Single Phase Hybrid 5 kW Low Voltage Inverter','OLI-1H5L','LV Inverter','Single','5 kW','Single Phase Hybrid 5 kW Low Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:37:53'),(6,'oli-1h6l','Single Phase Hybrid 6 kW Low Voltage Inverter','OLI-1H6L','LV Inverter','Single','6 kW','Single Phase Hybrid 6 kW Low Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(7,'oli-1h5l-2','Single Phase Hybrid 5 kW Low Voltage Inverter','OLI-1H5L-2','LV Inverter','Single','5 kW','Single Phase Hybrid 5 kW Low Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(8,'oli-3h15h','Three Phase Hybrid 15 kW High Voltage Inverter','OLI-3H15H','HV Inverter','Three','15 kW','Three Phase Hybrid 15 kW High Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(9,'oli-3h20h','Three Phase Hybrid 20 kW High Voltage Inverter','OLI-3H20H','HV Inverter','Three','20 kW','Three Phase Hybrid 20 kW High Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(10,'oli-3h25h','Three Phase Hybrid 25 kW High Voltage Inverter','OLI-3H25H','HV Inverter','Three','25 kW','Three Phase Hybrid 25 kW High Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(11,'oli-3h29-9h','Three Phase Hybrid 29.9 kW High Voltage Inverter','OLI-3H29.9H','HV Inverter','Three','29.9 kW','Three Phase Hybrid 29.9 kW High Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(12,'oli-3h30h','Three Phase Hybrid 30 kW High Voltage Inverter','OLI-3H30H','HV Inverter','Three','30 kW','Three Phase Hybrid 30 kW High Voltage Inverter',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(13,'oli-1h3h-aio','Single Phase Hybrid 3 kW High Voltage - All in One','OLI-1H3H-AIO','AIO','Single','3 kW','Single Phase Hybrid 3 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(14,'oli-1h3-6h-aio','Single Phase Hybrid 3.6 kW High Voltage - All in One','OLI-1H3.6H-AIO','AIO','Single','3.6 kW','Single Phase Hybrid 3.6 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(15,'oli-1h3-8h-aio','Single Phase Hybrid 3.8 kW High Voltage - All in One','OLI-1H3.8H-AIO','AIO','Single','3.8 kW','Single Phase Hybrid 3.8 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(16,'oli-1h4h-aio','Single Phase Hybrid 4 kW High Voltage - All in One','OLI-1H4H-AIO','AIO','Single','4 kW','Single Phase Hybrid 4 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(17,'oli-1h4-6h-aio','Single Phase Hybrid 4.6 kW High Voltage - All in One','OLI-1H4.6H-AIO','AIO','Single','4.6 kW','Single Phase Hybrid 4.6 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(18,'oli-1h5h-aio','Single Phase Hybrid 5 kW High Voltage - All in One','OLI-1H5H-AIO','AIO','Single','5 kW','Single Phase Hybrid 5 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(19,'oli-1h6h-aio','Single Phase Hybrid 6 kW High Voltage - All in One','OLI-1H6H-AIO','AIO','Single','6 kW','Single Phase Hybrid 6 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(20,'oli-1h8h-aio','Single Phase Hybrid 8 kW High Voltage - All in One','OLI-1H8H-AIO','AIO','Single','8 kW','Single Phase Hybrid 8 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(21,'oli-1h10h-aio','Single Phase Hybrid 10 kW High Voltage - All in One','OLI-1H10H-AIO','AIO','Single','10 kW','Single Phase Hybrid 10 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(22,'oli-1h12h-aio','Single Phase Hybrid 12 kW High Voltage - All in One','OLI-1H12H-AIO','AIO','Single','12 kW','Single Phase Hybrid 12 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(23,'oli-3h5h-aio','Three Phase Hybrid 5 kW High Voltage - All in One','OLI-3H5H-AIO','AIO','Three','5 kW','Three Phase Hybrid 5 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(24,'oli-3h6h-aio','Three Phase Hybrid 6 kW High Voltage - All in One','OLI-3H6H-AIO','AIO','Three','6 kW','Three Phase Hybrid 6 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(25,'oli-3h8h-aio','Three Phase Hybrid 8 kW High Voltage - All in One','OLI-3H8H-AIO','AIO','Three','8 kW','Three Phase Hybrid 8 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(26,'oli-3h10h-aio','Three Phase Hybrid 10 kW High Voltage - All in One','OLI-3H10H-AIO','AIO','Three','10 kW','Three Phase Hybrid 10 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(27,'oli-3h12h-aio','Three Phase Hybrid 12 kW High Voltage - All in One','OLI-3H12H-AIO','AIO','Three','12 kW','Three Phase Hybrid 12 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(28,'oli-3h15h-aio','Three Phase Hybrid 15 kW High Voltage - All in One','OLI-3H15H-AIO','AIO','Three','15 kW','Three Phase Hybrid 15 kW High Voltage - All in One',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(29,'oli-l16-100','51.2 V 100 Ah LFP Battery Low Voltage','OLI-L16-100','Battery','LV','5.12 kWh','51.2 V 100 Ah LFP Battery Low Voltage',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(30,'oli-h16-100','51.2 V 100 Ah LFP Battery High Voltage','OLI-H16-100','Battery','HV','5.12 kWh','51.2 V 100 Ah LFP Battery High Voltage',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(31,'oli-b7h-aio','All in One 7 kWh Battery','OLI-B7H-AIO','Battery','AIO','7 kWh','All in One 7 kWh Battery',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(32,'oli-b14h-aio','All in One 14 kWh Battery','OLI-B14H-AIO','Battery','AIO','14 kWh','All in One 14 kWh Battery',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(33,'oli-b21h-aio','All in One 21 kWh Battery','OLI-B21H-AIO','Battery','AIO','21 kWh','All in One 21 kWh Battery',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(34,'oli-b28h-aio','All in One 28 kWh Battery','OLI-B28H-AIO','Battery','AIO','28 kWh','All in One 28 kWh Battery',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(35,'oli-b35h-aio','All in One 35 kWh Battery','OLI-B35H-AIO','Battery','AIO','35 kWh','All in One 35 kWh Battery',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(36,'oli-b42h-aio','All in One 42 kWh Battery','OLI-B42H-AIO','Battery','AIO','42 kWh','All in One 42 kWh Battery',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(37,'oli-b49h-aio','All in One 49 kWh Battery','OLI-B49H-AIO','Battery','AIO','49 kWh','All in One 49 kWh Battery',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51'),(38,'oli-b56h-aio','All in One 56 kWh Battery','OLI-B56H-AIO','Battery','AIO','56 kWh','All in One 56 kWh Battery',NULL,NULL,0.00,NULL,1,0,'2026-12-17 10:28:11','2026-12-17 10:36:51');
/*!40000 ALTER TABLE `products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `schema_migrations`
--

DROP TABLE IF EXISTS `schema_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `schema_migrations` (
  `name` varchar(255) NOT NULL,
  `checksum` char(64) NOT NULL,
  `applied_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `schema_migrations`
--

LOCK TABLES `schema_migrations` WRITE;
/*!40000 ALTER TABLE `schema_migrations` DISABLE KEYS */;
/*!40000 ALTER TABLE `schema_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `serial_number_batches`
--

DROP TABLE IF EXISTS `serial_number_batches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `serial_number_batches` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `batch_number` varchar(100) NOT NULL,
  `product_id` bigint(20) unsigned NOT NULL,
  `production_month` char(7) NOT NULL,
  `quantity` int(11) NOT NULL,
  `created_by` bigint(20) unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `batch_number` (`batch_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `serial_number_batches`
--

LOCK TABLES `serial_number_batches` WRITE;
/*!40000 ALTER TABLE `serial_number_batches` DISABLE KEYS */;
/*!40000 ALTER TABLE `serial_number_batches` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `serial_numbers`
--

DROP TABLE IF EXISTS `serial_numbers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `serial_numbers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `batch_id` bigint(20) unsigned NOT NULL,
  `product_id` bigint(20) unsigned NOT NULL,
  `serial_number` varchar(150) NOT NULL,
  `qr_code` text DEFAULT NULL,
  `created_by` bigint(20) unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `purchase_date` date DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `serial_number` (`serial_number`),
  KEY `fk_serial_batch` (`batch_id`),
  CONSTRAINT `fk_serial_batch` FOREIGN KEY (`batch_id`) REFERENCES `serial_number_batches` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `serial_numbers`
--

LOCK TABLES `serial_numbers` WRITE;
/*!40000 ALTER TABLE `serial_numbers` DISABLE KEYS */;
/*!40000 ALTER TABLE `serial_numbers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `smtp_settings`
--

DROP TABLE IF EXISTS `smtp_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `smtp_settings` (
  `id` int(10) unsigned NOT NULL DEFAULT 1,
  `host` varchar(191) NOT NULL DEFAULT 'smtp.gmail.com',
  `port` int(10) unsigned NOT NULL DEFAULT 587,
  `secure` tinyint(1) NOT NULL DEFAULT 0,
  `username` varchar(191) NOT NULL DEFAULT 'arish@amvionlabs.com',
  `password` varchar(255) DEFAULT NULL,
  `from_email` varchar(191) NOT NULL DEFAULT 'arish@amvionlabs.com',
  `from_name` varchar(191) NOT NULL DEFAULT 'Olitec Clean Energy',
  `admin_email` varchar(191) NOT NULL DEFAULT 'arish@amvionlabs.com',
  `is_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `smtp_settings`
--

LOCK TABLES `smtp_settings` WRITE;
/*!40000 ALTER TABLE `smtp_settings` DISABLE KEYS */;
INSERT INTO `smtp_settings` VALUES (1,'smtp.hostinger.com',587,0,'arish@amvionlabs.com','Amvion.321','arish@amvionlabs.com','Olitec Clean Energy','training2@amvionlabs.com',1,'2026-11-20 09:35:30');
/*!40000 ALTER TABLE `smtp_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `support_requests`
--

DROP TABLE IF EXISTS `support_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `support_requests` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `ticket_number` varchar(50) NOT NULL,
  `user_id` int(10) unsigned DEFAULT NULL,
  `category` varchar(50) NOT NULL,
  `subject` varchar(150) NOT NULL,
  `message` text NOT NULL,
  `contact_name` varchar(150) NOT NULL,
  `contact_email` varchar(191) NOT NULL,
  `contact_mobile` varchar(20) NOT NULL,
  `status` enum('open','in_progress','resolved','closed') NOT NULL DEFAULT 'open',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_support_ticket` (`ticket_number`),
  KEY `idx_support_user` (`user_id`),
  KEY `idx_support_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `support_requests`
--

LOCK TABLES `support_requests` WRITE;
/*!40000 ALTER TABLE `support_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `support_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `users` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `email` varchar(191) NOT NULL,
  `mobile` varchar(20) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('customer','admin') NOT NULL DEFAULT 'customer',
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `is_email_verified` tinyint(1) NOT NULL DEFAULT 0,
  `address` varchar(255) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `pincode` varchar(10) DEFAULT NULL,
  `last_login_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_mobile` (`mobile`),
  KEY `idx_users_role_status` (`role`,`status`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'Olitec Administrator','admin@olitec.in','9840644034','scrypt$16384$8$1$D3jIsA67iW6bqQYjOcTxwQ==$ui3zSfWtGjtXbiQvX7KWf5gfmXaxRtcGpc7405YOg2Lm/vtlGi1bzupcvHz5mZXhvgaRSmsg6wj5bpqJpUkFYA==','admin','active',0,NULL,'Chennai','Tamil Nadu',NULL,'2026-12-17 10:29:09','2026-11-17 11:52:01','2026-12-17 10:29:09');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warranties`
--

DROP TABLE IF EXISTS `warranties`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `warranties` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `warranty_number` varchar(50) NOT NULL,
  `user_id` int(10) unsigned DEFAULT NULL,
  `customer_name` varchar(150) NOT NULL,
  `email` varchar(191) NOT NULL,
  `mobile` varchar(20) NOT NULL,
  `installation_address` text NOT NULL,
  `product_id` int(10) unsigned DEFAULT NULL,
  `product_model` varchar(100) NOT NULL,
  `serial_number` varchar(100) NOT NULL,
  `purchase_date` date NOT NULL,
  `installation_date` date DEFAULT NULL,
  `dealer_name` varchar(150) NOT NULL,
  `dealer_contact` varchar(50) DEFAULT NULL,
  `invoice_file` varchar(500) DEFAULT NULL,
  `installation_file` varchar(500) DEFAULT NULL,
  `status` enum('pending','active','expired','rejected') NOT NULL DEFAULT 'pending',
  `start_date` date DEFAULT NULL,
  `end_date` date DEFAULT NULL,
  `admin_remark` text DEFAULT NULL,
  `reviewed_by` int(10) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `submitted_at` datetime NOT NULL DEFAULT current_timestamp(),
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_warranties_number` (`warranty_number`),
  KEY `idx_warranties_user` (`user_id`),
  KEY `idx_warranties_product` (`product_id`),
  KEY `idx_warranties_serial_mobile` (`serial_number`,`mobile`),
  KEY `idx_warranties_status` (`status`),
  KEY `fk_warranties_reviewer` (`reviewed_by`),
  CONSTRAINT `fk_warranties_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_warranties_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_warranties_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warranties`
--

LOCK TABLES `warranties` WRITE;
/*!40000 ALTER TABLE `warranties` DISABLE KEYS */;
/*!40000 ALTER TABLE `warranties` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warranty_request_files`
--

DROP TABLE IF EXISTS `warranty_request_files`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `warranty_request_files` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `request_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned DEFAULT NULL COMMENT 'Set for a serial-number label photo',
  `kind` enum('installation','serial') NOT NULL,
  `storage_key` varchar(255) NOT NULL,
  `original_file_name` varchar(255) NOT NULL,
  `mime_type` varchar(100) NOT NULL,
  `size_bytes` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_warranty_request_files_key` (`storage_key`),
  KEY `idx_warranty_request_files_request` (`request_id`),
  CONSTRAINT `fk_warranty_request_files_request` FOREIGN KEY (`request_id`) REFERENCES `warranty_requests` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warranty_request_files`
--

LOCK TABLES `warranty_request_files` WRITE;
/*!40000 ALTER TABLE `warranty_request_files` DISABLE KEYS */;
/*!40000 ALTER TABLE `warranty_request_files` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warranty_request_items`
--

DROP TABLE IF EXISTS `warranty_request_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `warranty_request_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `request_id` int(10) unsigned NOT NULL,
  `serial_number` varchar(150) NOT NULL,
  `serial_key` varchar(150) DEFAULT NULL,
  `product_id` int(10) unsigned DEFAULT NULL,
  `product_type` varchar(100) DEFAULT NULL,
  `product_model` varchar(100) NOT NULL,
  `product_name` varchar(150) DEFAULT NULL,
  `warranty_id` int(10) unsigned DEFAULT NULL,
  `warranty_number` varchar(50) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_warranty_request_items_serial` (`serial_key`),
  KEY `idx_warranty_request_items_request` (`request_id`),
  CONSTRAINT `fk_warranty_request_items_request` FOREIGN KEY (`request_id`) REFERENCES `warranty_requests` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warranty_request_items`
--

LOCK TABLES `warranty_request_items` WRITE;
/*!40000 ALTER TABLE `warranty_request_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `warranty_request_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warranty_requests`
--

DROP TABLE IF EXISTS `warranty_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `warranty_requests` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `request_number` varchar(20) NOT NULL,
  `customer_name` varchar(100) NOT NULL,
  `mobile` char(10) NOT NULL,
  `email` varchar(191) NOT NULL,
  `state` varchar(80) NOT NULL,
  `pincode` char(6) NOT NULL,
  `city` varchar(100) NOT NULL,
  `address` varchar(500) NOT NULL,
  `installation_date` date NOT NULL,
  `installer_name` varchar(150) NOT NULL,
  `installer_contact` varchar(15) NOT NULL,
  `installer_state` varchar(80) NOT NULL,
  `installer_pincode` char(6) NOT NULL,
  `installer_city` varchar(100) NOT NULL,
  `installer_address` varchar(500) NOT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `admin_remark` varchar(500) DEFAULT NULL,
  `reviewed_by` int(10) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_warranty_requests_number` (`request_number`),
  KEY `idx_warranty_requests_status_created` (`status`,`created_at`),
  KEY `idx_warranty_requests_mobile` (`mobile`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warranty_requests`
--

LOCK TABLES `warranty_requests` WRITE;
/*!40000 ALTER TABLE `warranty_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `warranty_requests` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed
